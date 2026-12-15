import { fireEvent, render, screen, waitFor, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PagamentosFolha } from "./PagamentosFolha";
const mocks = vi.hoisted(() => ({
  enfileirar: vi.fn(),
  listar: vi.fn(),
  rpc: vi.fn(),
  toast: vi.fn(),
}));
vi.mock("sonner", () => ({ toast: { success: mocks.toast, error: mocks.toast } }));
vi.mock("@/lib/offline/fila", () => ({
  fila: () => ({ listar: mocks.listar, enfileirar: mocks.enfileirar }),
  assinarFila: () => () => {},
}));
vi.mock("@/lib/offline/sync", () => ({
  sincronizar: vi.fn(async () => ({ enviados: 0, erros: 0 })),
}));
vi.mock("@/lib/offline/cache", () => ({
  lerCache: vi.fn(async () => null),
  guardarCopiaOffline: vi.fn(async () => {}),
}));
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
vi.mock("@/integrations/supabase/client", () => {
  const chain = {
    select: () => chain,
    eq: () => chain,
    order: () => chain,
    range: async () => ({
      data: [
        {
          operacao_id: "anterior",
          empresa_id: "empresa",
          fechamento_id: "folha",
          colaborador_id: "colaborador",
          competencia: "2026-12-01",
          tipo: "quinzena",
          valor: 1000,
          data_pagamento: "2026-12-10",
          forma: "PIX",
          observacao: "",
          criado_em: "2026-12-10T00:00:00Z",
        },
      ],
      error: null,
    }),
  };
  return { supabase: { from: () => chain } };
});
beforeEach(() => {
  mocks.listar.mockResolvedValue([]);
  mocks.enfileirar.mockResolvedValue({ id: "fila" });
  mocks.toast.mockClear();
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
const props = {
  empresa: "empresa",
  usuario: "usuario",
  fechamento: "folha",
  colaborador: "colaborador",
  competencia: "2026-12",
  liquido: 3000,
  bloqueado: false,
};
describe("histórico e pagamento de folha", () => {
  it("mostra o saldo e enfileira pagamento sem considerar pago antes da confirmação", async () => {
    render(<PagamentosFolha {...props} />);
    await screen.findByText(/Pagamentos confirmados na nuvem/);
    expect(screen.getByText(/Saldo:/).textContent).toContain("2.000,00");
    fireEvent.change(screen.getByLabelText("Valor do pagamento"), { target: { value: "300" } });
    fireEvent.change(screen.getByLabelText("Forma de pagamento"), { target: { value: "PIX" } });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Registrar pagamento" }));
    await waitFor(() => expect(mocks.enfileirar).toHaveBeenCalledTimes(1));
    expect(mocks.enfileirar.mock.calls[0]?.[0]).toMatchObject({
      tipo: "folha_pagamento",
      empresa_id: "empresa",
      pagamento: { operacao_id: "operacao-estavel", valor_centavos: 30000 },
    });
  });
  it("impede pagamento acima do saldo", async () => {
    render(<PagamentosFolha {...props} />);
    await screen.findByText(/Pagamentos confirmados na nuvem/);
    fireEvent.change(screen.getByLabelText("Valor do pagamento"), { target: { value: "2001" } });
    fireEvent.change(screen.getByLabelText("Forma de pagamento"), { target: { value: "PIX" } });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Registrar pagamento" }));
    await waitFor(() =>
      expect(mocks.toast).toHaveBeenCalledWith(expect.stringMatching(/supera o saldo/)),
    );
    expect(mocks.enfileirar).not.toHaveBeenCalled();
  });
  it("guarda intenção offline sem marcar a parcela como paga", async () => {
    Object.defineProperty(navigator, "onLine", { configurable: true, value: false });
    try {
      render(<PagamentosFolha {...props} />);
      await screen.findByText(/Histórico indisponível offline/);
      fireEvent.change(screen.getByLabelText("Valor do pagamento"), { target: { value: "300" } });
      fireEvent.change(screen.getByLabelText("Forma de pagamento"), { target: { value: "PIX" } });
      fireEvent.click(screen.getByRole("checkbox"));
      fireEvent.click(screen.getByRole("button", { name: "Registrar pagamento" }));
      await waitFor(() => expect(mocks.enfileirar).toHaveBeenCalledTimes(1));
      expect(mocks.toast).toHaveBeenCalledWith(expect.stringMatching(/aguarda confirmação/));
      expect(screen.queryByText(/Pagamentos confirmados na nuvem/)).toBeNull();
    } finally {
      Object.defineProperty(navigator, "onLine", { configurable: true, value: true });
    }
  });
  it("mostra histórico em modo de recibo sem formulário de pagamento", async () => {
    render(<PagamentosFolha {...props} somenteConsulta />);
    await screen.findByText(/Pagamentos confirmados na nuvem/);
    expect(screen.getByText(/quinzena/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Registrar pagamento" })).toBeNull();
  });
});
