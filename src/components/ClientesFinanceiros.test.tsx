import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ClientesFinanceiros } from "./ClientesFinanceiros";

vi.mock("@/lib/financeiro-receitas-dados", () => ({
  carregarMovimentoFinanceiro: async () => ({
    clientes: [],
    offline: false,
    receitas: [
      {
        id: "v1",
        empresa_id: "A",
        cliente_nome: "Cliente Azul",
        cliente_documento: "",
        carga: "Carga 1",
        data: "2026-12-01",
        valor_centavos: 100000,
      },
    ],
    recebimentos: [
      {
        id: "p1",
        empresa_id: "A",
        receita_id: "v1",
        data: "2026-12-02",
        valor_centavos: 25000,
        historico: "Entrada",
      },
    ],
  }),
}));
it("abre ficha com compras, recebimentos e saldo por cliente", async () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <ClientesFinanceiros empresa="A" usuario="u" mes="2026-12" />
    </QueryClientProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: /Cliente Azul/ }));
  expect(screen.getByText("Ficha financeira: Cliente Azul")).toBeInTheDocument();
  expect(screen.getAllByText(/R\$\s*1\.000,00/).length).toBeGreaterThan(0);
  expect(screen.getAllByText(/R\$\s*250,00/).length).toBeGreaterThan(0);
  expect(screen.getAllByText(/R\$\s*750,00/).length).toBeGreaterThan(0);
  expect(screen.getByRole("button", { name: "Preparar relatório PDF" })).toBeEnabled();
});
