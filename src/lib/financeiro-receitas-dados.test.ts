import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), cache: new Map<string, unknown>() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: mocks.rpc } }));
vi.mock("./offline/conexao", () => ({ redeDisponivel: () => true }));
vi.mock("./registro", () => ({ capturarLog: async () => ({ acao: "teste" }) }));
vi.mock("./offline/db", () => ({
  idb: {
    put: async (_store: string, data: unknown, key: string) => {
      mocks.cache.set(key, data);
    },
    get: async (_store: string, key: string) => mocks.cache.get(key),
    del: async (_store: string, key: string) => {
      mocks.cache.delete(key);
    },
    keys: async () => [...mocks.cache.keys()],
  },
}));

import { registrarMovimentoFinanceiro } from "./financeiro-receitas-dados";
import { guardarOperacao, operacoesPendentes, removerOperacao } from "./financeiro-operacao";

const receita = "11111111-1111-4111-8111-111111111111";
const entrada = {
  receita_id: receita,
  data: "2026-12-05",
  valor_centavos: 6000,
  historico: "parcela",
  quitar: false,
};

describe("Recebimentos com servidor simulado", () => {
  beforeEach(() => {
    mocks.rpc.mockReset();
    mocks.cache.clear();
  });

  it("encaminha edição com empresa, identificador idempotente e dados validados", async () => {
    mocks.rpc.mockResolvedValue({ data: receita, error: null });
    const dados = {
      receita_id: receita,
      cliente_nome: "Cliente",
      cliente_documento: "",
      carga: "Carga",
      data: "2026-12-01",
      valor_centavos: 8000,
    };
    await registrarMovimentoFinanceiro("empresa-A", "chave-estavel", "editar_venda", dados);
    expect(mocks.rpc).toHaveBeenCalledWith(
      "financeiro_registrar",
      expect.objectContaining({
        _empresa: "empresa-A",
        _operacao: "chave-estavel",
        _acao: "editar_venda",
        _dados: dados,
      }),
    );
  });

  it("informa quando o banco ainda não reconhece a edição", async () => {
    mocks.rpc.mockResolvedValue({
      data: null,
      error: { code: "P0001", message: "Operação inválida" },
    });
    const dados = {
      receita_id: receita,
      cliente_nome: "Cliente",
      cliente_documento: "",
      carga: "Carga",
      data: "2026-12-01",
      valor_centavos: 8000,
    };
    await expect(
      registrarMovimentoFinanceiro("empresa-A", "chave", "editar_venda", dados),
    ).rejects.toMatchObject({
      message: expect.stringContaining("migration 0063"),
      rejeicaoConfirmada: true,
    });
  });

  it("reenvia a mesma chave e conteúdo sem criar segunda operação no modelo simulado", async () => {
    const salvos = new Map<string, unknown>();
    mocks.rpc.mockImplementation(async (_nome, args) => {
      if (!salvos.has(args._operacao)) salvos.set(args._operacao, args._dados);
      return { data: args._operacao, error: null };
    });
    await registrarMovimentoFinanceiro("empresa-A", "operacao-1", "receber", entrada);
    await registrarMovimentoFinanceiro("empresa-A", "operacao-1", "receber", entrada);
    expect(salvos.size).toBe(1);
    expect(mocks.rpc).toHaveBeenCalledTimes(2);
    expect(mocks.rpc.mock.calls[0]?.[1]).toMatchObject({
      _empresa: "empresa-A",
      _operacao: "operacao-1",
      _dados: entrada,
    });
  });

  it("encaminha quitação e limita concorrência no modelo simulado", async () => {
    let saldo = 10000;
    let fila = Promise.resolve();
    mocks.rpc.mockImplementation((_nome, args) => {
      const atual = fila.then(() => {
        const valor = args._dados.quitar ? saldo : args._dados.valor_centavos;
        if (valor <= 0 || valor > saldo)
          return { data: null, error: { code: "P0001", message: "Saldo insuficiente" } };
        saldo -= valor;
        return { data: args._operacao, error: null };
      });
      fila = atual.then(() => undefined);
      return atual;
    });
    const resultados = await Promise.allSettled([
      registrarMovimentoFinanceiro("empresa-A", "op-1", "receber", entrada),
      registrarMovimentoFinanceiro("empresa-A", "op-2", "receber", entrada),
    ]);
    expect(resultados.map((r) => r.status)).toEqual(["fulfilled", "rejected"]);
    expect(saldo).toBe(4000);
    await registrarMovimentoFinanceiro("empresa-A", "op-3", "receber", {
      ...entrada,
      valor_centavos: 4000,
      quitar: true,
    });
    expect(saldo).toBe(0);
    expect(mocks.rpc.mock.calls[2]?.[1]._dados.quitar).toBe(true);
  });

  it("mantém operações pendentes separadas por empresa e usuário", async () => {
    const a = { id: "1", empresa: "A", usuario: "u", acao: "receber" as const, dados: entrada };
    const b = { ...a, empresa: "B" };
    await guardarOperacao(a);
    await guardarOperacao(b);
    expect(await operacoesPendentes("A", "u")).toEqual([a]);
    expect(await operacoesPendentes("B", "u")).toEqual([b]);
    expect(await operacoesPendentes("A", "outro")).toEqual([]);
    await removerOperacao(a);
    expect(await operacoesPendentes("B", "u")).toEqual([b]);
  });
});
