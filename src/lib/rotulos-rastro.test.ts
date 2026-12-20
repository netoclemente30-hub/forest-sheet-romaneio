import { describe, expect, it } from "vitest";
import { rotularRastros } from "./rotulos-rastro";
import type { PontoRastro } from "./exploracao";

const ponto = (id: string, sessao_id: string | null, capturado_em: string): PontoRastro =>
  ({ id, empresa_id: "empresa", autex: "A", sessao_id, capturado_em, lat: -8, lng: -63, precisao: 5, user_id: "u" });

describe("rótulos de rastros", () => {
  it("agrupa por sessão e numera cronologicamente, incluindo dados antigos", () => {
    const entrada = [ponto("3", "b", "2026-01-03"), ponto("2", null, "2026-01-02"), ponto("1", "a", "2026-01-01"), ponto("4", "a", "2026-01-01")];
    const antes = JSON.stringify(entrada);
    const result = rotularRastros(entrada);
    expect(result.map(r => [r.id, r.nome])).toEqual([["a", "Rastro 1"], ["antigo", "Rastro 2"], ["b", "Rastro 3"]]);
    expect(result[0]?.pontos.map(p => p.id)).toEqual(["1", "4"]);
    expect(JSON.stringify(entrada)).toBe(antes);
  });
  it("desempata sessões na mesma data de forma independente da ordem recebida", () => {
    const entrada = [ponto("2", "b", "2026-01-01"), ponto("1", "a", "2026-01-01")];
    expect(rotularRastros(entrada).map(r => r.id)).toEqual(["a", "b"]);
    expect(rotularRastros([...entrada].reverse()).map(r => r.id)).toEqual(["a", "b"]);
  });
});
