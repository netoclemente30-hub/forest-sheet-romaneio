import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { EtiquetaPacoteDialog } from "./EtiquetaPacoteDialog";
import type { PacoteSerrado } from "@/lib/madeira-serrada";

const EMPRESA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ID = "11111111-1111-4111-8111-111111111111";
const TOKEN = "22222222-2222-4222-8222-222222222222";
const mocks = vi.hoisted(() => ({ rpc: vi.fn(), online: true }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { rpc: (...a: unknown[]) => ({ abortSignal: () => mocks.rpc(...a) }) },
}));
vi.mock("@/lib/offline/conexao", async (orig) => ({
  ...(await orig<typeof import("@/lib/offline/conexao")>()),
  redeDisponivel: () => mocks.online,
}));
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);

const item = {
  id: "i1",
  pacote_id: ID,
  empresa_id: EMPRESA,
  especie: "Cupiúba",
  tipo_peca: "Viga",
  grossura: 5,
  largura: 15,
  distribuicao_pecas: { "6.0": 10 },
  total_pecas: 10,
  volume_m3: 0.45,
};
const pacote = {
  id: ID,
  empresa_id: EMPRESA,
  numero: "25",
  autex: "A1",
  data: "2026-11-08",
  observacoes: "",
  created_at: "",
  carga_id: null,
  toras_origem: [],
  publico_id: null,
  itens: [item],
} as unknown as PacoteSerrado;
const ficha = {
  tipo: "pacote",
  numero: "25",
  data: "2026-11-08",
  empresa: null,
  pacotes: [{ numero: "25", itens: [item], toras: [] }],
};

function abrir(p: PacoteSerrado = pacote) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <EtiquetaPacoteDialog empresa={EMPRESA} pacote={p} podePublicar onFechar={() => {}} />
    </QueryClientProvider>,
  );
}
const botaoPdf = () => screen.queryByRole("button", { name: /Baixar PDF/ });

afterEach(() => {
  cleanup();
  localStorage.clear();
  mocks.rpc.mockReset();
  mocks.online = true;
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

it("sem QR validado não há PDF; offline mostra erro; ao voltar a internet a mesma tentativa libera", async () => {
  vi.stubEnv("VITE_SUPABASE_URL", "https://banco.example");
  vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "publicavel");
  const fetcher = vi.fn().mockResolvedValue(Response.json(ficha));
  vi.stubGlobal("fetch", fetcher);
  mocks.rpc.mockResolvedValue({ data: TOKEN, error: null });
  mocks.online = false;
  abrir();
  expect(botaoPdf()).toBeNull();
  expect(screen.queryByText(new RegExp(ID))).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Gerar QR da etiqueta" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(/Sem internet/);
  expect(botaoPdf()).toBeNull();
  expect(mocks.rpc).not.toHaveBeenCalled();

  mocks.online = true;
  fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
  expect(await screen.findByRole("button", { name: /Baixar PDF/ })).toBeEnabled();
  expect(mocks.rpc).toHaveBeenCalledTimes(1);
  expect(mocks.rpc).toHaveBeenCalledWith("publicar_rastreabilidade_serrada", {
    _empresa: EMPRESA,
    _tipo: "pacote",
    _id: ID,
  });
  // Consulta pública real: sem sessão do usuário, só com a chave pública.
  const [, opcoes] = fetcher.mock.calls[0] as [string, RequestInit];
  expect(opcoes.credentials).toBe("omit");
  expect(Object.keys(opcoes.headers as object)).not.toContain("Authorization");
  expect(screen.getByText(new RegExp(`/t/serrada/${TOKEN}$`))).toBeInTheDocument();
  expect(screen.queryByRole("alert")).toBeNull();
});

it("falha da consulta pública mantém a etiqueta bloqueada", async () => {
  vi.stubEnv("VITE_SUPABASE_URL", "https://banco.example");
  vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "publicavel");
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("erro", { status: 500 })));
  mocks.rpc.mockResolvedValue({ data: TOKEN, error: null });
  abrir();
  fireEvent.click(screen.getByRole("button", { name: "Gerar QR da etiqueta" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(/consulta pública não respondeu/);
  expect(botaoPdf()).toBeNull();
});

it("pacote pendente de envio não gera QR; etiqueta já validada reimprime offline", async () => {
  abrir({ ...pacote, fila_id: "f1" });
  fireEvent.click(screen.getByRole("button", { name: "Gerar QR da etiqueta" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(/ainda não foi enviado/);
  expect(botaoPdf()).toBeNull();
  cleanup();

  localStorage.setItem(
    `etiqueta-pacote-validada:v1:${EMPRESA}:${ID}`,
    JSON.stringify({
      v: 1,
      empresa: EMPRESA,
      publicoId: TOKEN,
      validadaEm: "2026-12-01T10:00:00.000Z",
      pacote: { ...pacote, publico_id: TOKEN },
      armazenada: true,
    }),
  );
  mocks.online = false;
  abrir({ ...pacote, publico_id: TOKEN });
  expect(await screen.findByRole("button", { name: /Baixar PDF/ })).toBeEnabled();
  expect(screen.getByText(/Reimpressão da etiqueta conferida/)).toBeInTheDocument();
  expect(mocks.rpc).not.toHaveBeenCalled();
});
