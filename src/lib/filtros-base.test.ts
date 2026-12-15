import { describe, expect, it } from "vitest";
import { filtrarBase, resumoBase } from "./filtros-base";

describe("filtros e totais da Base", () => {
  const dados = [
    { nome_vulgar: "Cupiúba", categoria: "A explorar", volume: 2 },
    { nome_vulgar: "Cupiúba", categoria: "Porta semente", volume: 8 },
    { nome_vulgar: "Jatobá", categoria: "Remanescente", volume: 10 },
    { nome_vulgar: "Cupiúba", categoria: "Outras", volume: 10 },
    { nome_vulgar: "Jatobá", categoria: "Substituta", volume: 10 },
    { nome_vulgar: "Jatobá", categoria: "Explorável", volume: 3 },
    { nome_vulgar: "Jatobá", categoria: "Comercial", volume: 4 },
  ];
  it("soma somente os volumes exploráveis", () => {
    expect(resumoBase(dados)).toEqual({ quantidade: 3, censo: 7, volume: 9 });
  });
  it("conta Corte junto às categorias exploráveis anteriores", () => {
    expect(resumoBase([...dados, { nome_vulgar: "Jatobá", categoria: "Corte", volume: 3.5 }])).toEqual({ quantidade: 4, censo: 8, volume: 12.5 });
  });
  it("combina espécie e categoria e recalcula o volume do subconjunto", () => {
    const filtradas = filtrarBase(dados, ["Cupiúba"], ["A explorar", "Porta semente"]);
    expect(filtradas).toHaveLength(2);
    expect(resumoBase(filtradas)).toEqual({ quantidade: 1, censo: 2, volume: 2 });
  });
});
