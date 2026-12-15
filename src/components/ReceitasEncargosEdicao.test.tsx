import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { ReceitasEncargosFinanceiros } from "./ReceitasEncargosFinanceiros";

const mocks = vi.hoisted(() => ({ registrar: vi.fn(), offline: false }));
vi.mock("@/lib/financeiro-receitas-dados", () => ({
  carregarMovimentoFinanceiro: async () => ({
    offline: mocks.offline,
    clientes: [],
    totais: {
      vendido: 10000,
      recebido: 4000,
      a_receber: 6000,
      encargos_previstos: 2000,
      encargos_pagos: 2000,
      encargos_pendentes: 0,
    },
    receitas: [
      {
        id: "11111111-1111-4111-8111-111111111111",
        empresa_id: "A",
        cliente_nome: "Cliente",
        cliente_documento: "",
        carga: "Carga 1",
        data: "2026-12-01",
        valor_centavos: 10000,
      },
    ],
    recebimentos: [
      {
        id: "p1",
        empresa_id: "A",
        receita_id: "11111111-1111-4111-8111-111111111111",
        data: "2026-12-02",
        valor_centavos: 4000,
        historico: "entrada",
      },
    ],
    encargos: [
      {
        id: "22222222-2222-4222-8222-222222222222",
        empresa_id: "A",
        competencia: "2026-12-01",
        tipo: "FGTS",
        descricao: "Guia",
        valor_centavos: 2000,
        vencimento: "2026-12-20",
        pago_em: "2026-12-15",
      },
    ],
  }),
  registrarMovimentoFinanceiro: mocks.registrar,
}));
vi.mock("@/lib/financeiro-operacao", () => ({
  guardarOperacao: vi.fn(async () => {}),
  removerOperacao: vi.fn(async () => {}),
  operacoesPendentes: vi.fn(async () => []),
}));
beforeEach(() => {
  mocks.offline = false;
  mocks.registrar.mockReset().mockResolvedValue("ok");
});
function abrir(modo: "receitas" | "encargos") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ReceitasEncargosFinanceiros
        empresa="A"
        usuario="u"
        mes="2026-12"
        modo={modo}
        somenteConsulta={false}
      />
    </QueryClientProvider>,
  );
}
it("abre a venda, envia edição e mantém a identificação da empresa", async () => {
  abrir("receitas");
  const botao = await screen.findByRole("button", { name: "Editar venda" });
  await waitFor(() => expect(botao).toBeEnabled());
  fireEvent.click(botao);
  fireEvent.change(screen.getByLabelText("Identificação da carga"), {
    target: { value: "Carga corrigida" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
  await waitFor(() =>
    expect(mocks.registrar).toHaveBeenCalledWith(
      "A",
      expect.any(String),
      "editar_venda",
      expect.objectContaining({ carga: "Carga corrigida", valor_centavos: 10000 }),
    ),
  );
});
it("abre o encargo pago com valor preservado e envia somente os campos editáveis", async () => {
  abrir("encargos");
  const botao = await screen.findByRole("button", { name: "Editar encargo" });
  await waitFor(() => expect(botao).toBeEnabled());
  fireEvent.click(botao);
  expect(screen.getByLabelText("Valor da obrigação (R$)")).toHaveAttribute("readonly");
  fireEvent.change(screen.getByLabelText("Descrição"), { target: { value: "Guia corrigida" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
  await waitFor(() =>
    expect(mocks.registrar).toHaveBeenCalledWith(
      "A",
      expect.any(String),
      "editar_encargo",
      expect.objectContaining({ descricao: "Guia corrigida", valor_centavos: 2000 }),
    ),
  );
  const dados = mocks.registrar.mock.calls[0]?.[3] as Record<string, unknown>;
  expect(dados).not.toHaveProperty("pago_em");
});
it("não permite abrir edição sem conexão", async () => {
  mocks.offline = true;
  abrir("receitas");
  expect(await screen.findByRole("button", { name: "Editar venda" })).toBeDisabled();
  expect(screen.getByRole("status")).toHaveTextContent(/Sem internet/);
});
