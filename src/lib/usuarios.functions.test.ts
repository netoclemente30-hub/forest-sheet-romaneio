import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  listUsers: vi.fn(),
  from: vi.fn(),
  authenticatedFrom: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    const builder = {
      middleware: () => builder,
      inputValidator: () => builder,
      handler: (handler: unknown) => handler,
    };
    return builder;
  },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { auth: { admin: { listUsers: mocks.listUsers } }, from: mocks.from },
}));
import { listarEmpresas, listarUsuarios, statusFuncoes } from "./usuarios.functions";
const listar = listarUsuarios as unknown as (input: { context: unknown }) => Promise<unknown>;
const listarEmpresasAutenticada = listarEmpresas as unknown as (input: {
  context: unknown;
}) => Promise<unknown>;
const context = { userId: "admin-a", supabase: { rpc: mocks.rpc, from: mocks.authenticatedFrom } };

beforeEach(() => {
  vi.resetAllMocks();
  mocks.listUsers.mockResolvedValue({
    data: {
      users: [
        { id: "a", email: "a@example.test" },
        { id: "b", email: "b@example.test" },
      ],
    },
    error: null,
  });
  mocks.from.mockImplementation((table: string) => {
    const response = {
      data:
        table === "empresa_usuarios"
          ? [
              { user_id: "a", empresa_id: "empresa-a" },
              { user_id: "b", empresa_id: "empresa-b" },
            ]
          : [],
      error: null,
    };
    return { select: () => ({ ...response, in: () => Promise.resolve(response) }) };
  });
  mocks.authenticatedFrom.mockImplementation((table: string) => {
    let empresaId: string | null = null;
    const rows = [
      { id: "empresa-a", nome: "A", cnpj: null, status: "ativa" },
      { id: "empresa-b", nome: "B", cnpj: null, status: "ativa" },
    ];
    const query = {
      select: (_fields: string, _options?: unknown) => query,
      order: () => query,
      eq: (_column: string, value: string) => {
        if (table === "empresas") {
          empresaId = value;
          return query;
        }
        return Promise.resolve({ count: value === "empresa-a" ? 3 : 8, error: null });
      },
      then: (resolve: (v: unknown) => unknown) =>
        resolve({ data: rows.filter((e) => !empresaId || e.id === empresaId), error: null }),
    };
    return query;
  });
});

describe("listagem administrativa no servidor", () => {
  it("lista empresas e conta toras com o cliente autenticado, respeitando as linhas retornadas", async () => {
    mocks.rpc.mockImplementation((name: string, args?: { _role: string }) =>
      Promise.resolve({
        data: name === "has_role" ? args?._role === "superadmin" : null,
        error: null,
      }),
    );
    const resultado = (await listarEmpresasAutenticada({ context })) as {
      id: string;
      toras: number;
    }[];
    expect(resultado).toEqual([
      { id: "empresa-a", nome: "A", cnpj: null, status: "ativa", toras: 3 },
      { id: "empresa-b", nome: "B", cnpj: null, status: "ativa", toras: 8 },
    ]);
    expect(mocks.authenticatedFrom).toHaveBeenCalledWith("empresas");
    expect(mocks.authenticatedFrom).toHaveBeenCalledWith("toras");
    expect(mocks.from).not.toHaveBeenCalled();
  });

  for (const falha of [false, true]) {
    it(`nega admin sem empresa (erro de consulta: ${falha}) antes de usar acesso privilegiado`, async () => {
      mocks.rpc.mockImplementation((name: string, args?: { _role: string }) =>
        Promise.resolve({
          data: name === "has_role" ? args?._role === "admin" : null,
          error: name === "admin_minha_empresa" && falha ? { message: "Falha de vínculo" } : null,
        }),
      );
      await expect(listar({ context })).rejects.toThrow();
      expect(mocks.listUsers).not.toHaveBeenCalled();
    });
  }
  it("admin recebe somente funcionários da própria empresa", async () => {
    mocks.rpc.mockImplementation((name: string, args?: { _role: string }) =>
      Promise.resolve({
        data: name === "has_role" ? args?._role === "admin" : "empresa-a",
        error: null,
      }),
    );
    expect(await listar({ context })).toEqual([expect.objectContaining({ id: "a" })]);
  });
  it("somente superadmin pode listar empresas diferentes", async () => {
    mocks.rpc.mockResolvedValue({ data: true, error: null });
    expect(await listar({ context })).toHaveLength(2);
  });
  it("nega funcionário comum", async () => {
    mocks.rpc.mockResolvedValue({ data: false, error: null });
    await expect(listar({ context })).rejects.toThrow();
    expect(mocks.listUsers).not.toHaveBeenCalled();
  });
});

describe("diagnóstico da estrutura de funções", () => {
  const verificar = statusFuncoes as unknown as (input: {
    context: unknown;
  }) => Promise<{ habilitadas: boolean }>;
  it.each(["42P01", "PGRST205", "PGRST202"])("indica estrutura ausente para %s", async (code) => {
    mocks.rpc.mockResolvedValue({ data: true, error: null });
    mocks.from.mockReturnValue({
      select: vi.fn().mockResolvedValue({ error: { code, message: "não existe" } }),
    });
    await expect(verificar({ context })).resolves.toEqual({ habilitadas: false });
  });
  it("propaga erro de permissão em vez de informar estrutura ausente", async () => {
    mocks.rpc.mockResolvedValue({ data: true, error: null });
    mocks.from.mockReturnValue({
      select: vi.fn().mockResolvedValue({ error: { code: "42501", message: "Acesso negado" } }),
    });
    await expect(verificar({ context })).rejects.toThrow("42501: Acesso negado");
  });
});
