import { describe, expect, it } from "vitest";
import { estruturaDeFuncoesAusente, mensagemErroFuncoes } from "./status-funcoes";

describe("diagnóstico de funções", () => {
  it.each(["42P01", "PGRST205", "PGRST202"])("identifica objeto ausente: %s", (code) => {
    expect(estruturaDeFuncoesAusente({ code })).toBe(true);
  });
  it.each(["42501", "PGRST301", "500", ""])("não confunde erro %s com objeto ausente", (code) => {
    expect(estruturaDeFuncoesAusente({ code })).toBe(false);
  });
  it("preserva status e mensagem sem classificar como preparação", () => {
    expect(mensagemErroFuncoes({ status: 403, message: "Acesso negado" })).toBe(
      "HTTP 403: Acesso negado",
    );
    expect(mensagemErroFuncoes(new Error("Failed to fetch"))).toBe("Failed to fetch");
  });
});
