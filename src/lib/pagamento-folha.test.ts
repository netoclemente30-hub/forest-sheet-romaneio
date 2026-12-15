import { describe, expect, it } from "vitest";
import { resumoPagamentos, type PagamentoConfirmado } from "./pagamento-folha";
import {
  criarFila,
  pertenceAoContexto,
  type FilaStore,
  type ItemFila,
  type Op,
} from "./offline/fila";
import { sincronizar } from "./offline/sync";
const pagamento = (id: string, valor: number): PagamentoConfirmado => ({
  operacao_id: id,
  empresa_id: "empresa",
  fechamento_id: "folha",
  colaborador_id: "colaborador",
  competencia: "2026-12-01",
  tipo: "parcial",
  valor,
  data_pagamento: "2026-12-15",
  forma: "PIX",
  observacao: "",
  criado_em: "2026-12-15T00:00:00Z",
});
function memoria(): FilaStore {
  const itens = new Map<string, ItemFila>();
  return {
    all: async () => [...itens.values()],
    put: async (i) => {
      itens.set(i.id, i);
    },
    del: async (id) => {
      itens.delete(id);
    },
  };
}
describe("pagamentos de folha", () => {
  it("apresenta parcialmente pago e quitado sem descontar parcelas duas vezes", () => {
    expect(resumoPagamentos(300000, [pagamento("a", 1000), pagamento("b", 300)])).toMatchObject({
      pagoCentavos: 130000,
      saldoCentavos: 170000,
      status: "parcial",
    });
    expect(
      resumoPagamentos(300000, [pagamento("a", 1000), pagamento("b", 300), pagamento("c", 1700)]),
    ).toMatchObject({ saldoCentavos: 0, status: "quitado" });
    expect(() => resumoPagamentos(300000, [pagamento("a", 1000), pagamento("a", 1000)])).toThrow(
      /duplicado/,
    );
    expect(() => resumoPagamentos(300000, [pagamento("a", 3001)])).toThrow(/superam/);
  });
  it("isola pendência de pagamento por usuário e empresa", () => {
    const item = {
      id: "fila",
      usuario_id: "u1",
      criadoEm: 1,
      op: {
        tipo: "folha_pagamento",
        empresa_id: "e1",
        log: {
          acao: "Pagamento",
          detalhe: "",
          user_email: null,
          lat: null,
          lng: null,
          criado_em: "2026-12-15",
        },
        pagamento: {
          operacao_id: "id",
          fechamento_id: "f",
          colaborador_id: "c",
          competencia: "2026-12-01",
          tipo: "parcial",
          valor_centavos: 100,
          data_pagamento: "2026-12-15",
          forma: "PIX",
          observacao: "",
        },
      },
    } as ItemFila;
    expect(pertenceAoContexto(item, { id: "u1", email: null }, "e1")).toBe(true);
    expect(pertenceAoContexto(item, { id: "u2", email: null }, "e1")).toBe(false);
    expect(pertenceAoContexto(item, { id: "u1", email: null }, "e2")).toBe(false);
  });
  it("mantém a chave da operação ao reenviar após resposta perdida", async () => {
    const f = criarFila(memoria());
    const op: Op = {
      tipo: "folha_pagamento",
      empresa_id: "empresa",
      log: {
        operacao_id: "op-estavel",
        acao: "Pagamento",
        detalhe: "",
        user_email: null,
        lat: null,
        lng: null,
        criado_em: "2026-12-15",
      },
      pagamento: {
        operacao_id: "op-estavel",
        fechamento_id: "folha",
        colaborador_id: "colaborador",
        competencia: "2026-12-01",
        tipo: "parcial",
        valor_centavos: 100000,
        data_pagamento: "2026-12-15",
        forma: "PIX",
        observacao: "",
      },
    };
    const item = await f.enfileirar(op);
    const chaves: string[] = [];
    let primeira = true;
    const enviar = async (enviada: Op) => {
      if (enviada.tipo === "folha_pagamento") chaves.push(enviada.pagamento.operacao_id);
      if (primeira) {
        primeira = false;
        throw new Error("Network response lost");
      }
    };
    await sincronizar(f, enviar);
    expect((await f.listar())[0]?.id).toBe(item.id);
    await expect(f.remover(item.id)).rejects.toThrow(/pode ter sido confirmado/);
    await sincronizar(f, enviar);
    expect(chaves).toEqual(["op-estavel", "op-estavel"]);
    expect(await f.listar()).toHaveLength(0);
  });
});
