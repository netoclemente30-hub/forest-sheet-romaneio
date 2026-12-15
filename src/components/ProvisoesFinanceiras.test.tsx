import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProvisoesFinanceiras } from "./ProvisoesFinanceiras";
const mocks = vi.hoisted(() => ({ carregar: vi.fn(), rpc: vi.fn(), toast: vi.fn() }));
vi.mock("@/lib/provisoes-dados", () => ({ carregarProvisoes: mocks.carregar }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: mocks.rpc } }));
vi.mock("sonner", () => ({ toast: { error: mocks.toast, success: mocks.toast } }));
vi.mock("@/lib/registro", () => ({
  capturarLog: vi.fn(async () => ({
    operacao_id: "operacao-estavel",
    acao: "Pagamento",
    detalhe: "",
    user_email: null,
    lat: null,
    lng: null,
    criado_em: "2026-12-15",
  })),
}));
const props = {
  empresa: "empresa",
  usuario: "usuario",
  colaboradores: [
    {
      id: "c",
      nome: "Colaborador Teste",
      salario: 3000,
      admissao: "2025-01-01",
      ativo: true,
      vinculo: "clt",
    },
  ],
  somenteConsulta: false,
  dadosFinanceirosDisponiveis: true,
};
function abrir(p = props) {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
        })
      }
    >
      <ProvisoesFinanceiras {...p} />
    </QueryClientProvider>,
  );
}
async function selecionar() {
  await screen.findByRole("button", { name: /Colaborador Teste/ });
  await waitFor(() => expect(screen.queryByText("Conferindo presenças e pagamentos…")).toBeNull());
  fireEvent.click(screen.getByRole("button", { name: /Colaborador Teste/ }));
  fireEvent.change(screen.getByLabelText("Referência do cálculo"), {
    target: { value: "2026-12-31" },
  });
  fireEvent.click(
    screen.getByText("Conferi valores, períodos e pagamentos anteriores com o contador."),
  );
}
beforeEach(() => {
  mocks.carregar.mockResolvedValue({ pagamentos: [], presencas: [], salarios: [] });
  mocks.rpc.mockImplementation(async (_nome, d) => ({
    data: { ...d._dados, id: "p", registrado_por: "usuario", criado_em: "2026-12-15" },
    error: null,
  }));
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
describe("seção de provisões", () => {
  it("presenças locais pendentes impedem pagamento calculado", async () => {
    mocks.carregar.mockResolvedValue({
      pagamentos: [],
      presencas: [],
      salarios: [],
      pendentes: ["c"],
    });
    abrir();
    await screen.findByRole("button", { name: /Colaborador Teste/ });
    fireEvent.click(screen.getByRole("button", { name: /Colaborador Teste/ }));
    await screen.findByText("Sincronize as presenças pendentes deste aparelho antes de calcular.");
    expect(screen.getByRole("button", { name: "Registrar pagamento da provisão" })).toBeDisabled();
  });
  it("presença antiga sem vínculo exige conferência da identidade", async () => {
    mocks.carregar.mockResolvedValue({
      pagamentos: [],
      salarios: [],
      presencas: [
        {
          colaborador_id: null,
          funcionario: "Colaborador Teste",
          data: "2026-01-01",
          status: "falta_dia_todo",
        },
      ],
    });
    abrir();
    await screen.findByRole("button", { name: /Colaborador Teste/ });
    fireEvent.click(screen.getByRole("button", { name: /Colaborador Teste/ }));
    await screen.findByText(
      "Há presenças antigas sem vínculo deste colaborador. Confira a identificação antes de calcular.",
    );
    expect(screen.getByRole("button", { name: "Registrar pagamento da provisão" })).toBeDisabled();
  });
  it("salva por RPC e só confirma saldo/recibo depois da resposta", async () => {
    abrir();
    await selecionar();
    fireEvent.click(screen.getByRole("button", { name: "Registrar pagamento da provisão" }));
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledTimes(1));
    await screen.findByRole("button", { name: "Imprimir recibo / demonstrativo" });
    expect(mocks.rpc.mock.calls[0]?.[0]).toBe("registrar_provisao_pagamento");
    expect(mocks.rpc.mock.calls[0]?.[1]._dados).toMatchObject({
      empresa_id: "empresa",
      colaborador_id: "c",
      valor_liquido: 1500,
      chave_idempotencia: "operacao-estavel",
    });
  });
  it("preserva operação após resposta perdida e repete a mesma chave", async () => {
    mocks.rpc.mockRejectedValueOnce(Error("network"));
    abrir();
    await selecionar();
    fireEvent.click(screen.getByRole("button", { name: "Registrar pagamento da provisão" }));
    await screen.findByRole("button", { name: "Tentar novamente a mesma operação" });
    expect(screen.getByLabelText("Tipo de provisão")).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente a mesma operação" }));
    await screen.findByRole("button", { name: "Imprimir recibo / demonstrativo" });
    expect(mocks.rpc.mock.calls[0]?.[1]).toEqual(mocks.rpc.mock.calls[1]?.[1]);
  });
  it("registra histórico com valores informados sem novo desembolso", async () => {
    abrir();
    await selecionar();
    fireEvent.click(screen.getByText(/Lançamento de histórico anterior/));
    fireEvent.change(screen.getByLabelText("Bruto histórico"), { target: { value: "1000" } });
    fireEvent.change(screen.getByLabelText("INSS histórico"), { target: { value: "0" } });
    fireEvent.click(
      screen.getByText("Conferi valores, períodos e pagamentos anteriores com o contador."),
    );
    fireEvent.click(screen.getByRole("button", { name: "Registrar histórico anterior" }));
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledTimes(1));
    expect(mocks.rpc.mock.calls[0]?.[1]._dados).toMatchObject({
      eh_historico: true,
      valor_liquido: 1000,
    });
  });
  it("consulta sem autorização de escrita não oferece pagamento", async () => {
    abrir({ ...props, somenteConsulta: true });
    await screen.findByText(/Seu cargo pode consultar e imprimir/);
    fireEvent.click(screen.getByRole("button", { name: /Colaborador Teste/ }));
    expect(screen.queryByRole("button", { name: "Registrar pagamento da provisão" })).toBeNull();
  });
  it("sem empresa não deixa carregamento eterno", () => {
    abrir({ ...props, empresa: "" });
    expect(
      screen.getByText("Selecione uma empresa no topo para conferir os saldos."),
    ).toBeVisible();
    expect(screen.queryByText("Conferindo presenças e pagamentos…")).toBeNull();
  });
  it("histórico indisponível bloqueia pagamentos", async () => {
    mocks.carregar.mockRejectedValue(Error("falha"));
    abrir();
    await screen.findByRole("button", { name: "Tentar carregar novamente" });
    fireEvent.click(screen.getByRole("button", { name: /Colaborador Teste/ }));
    expect(screen.getByRole("button", { name: "Registrar pagamento da provisão" })).toBeDisabled();
  });
});
