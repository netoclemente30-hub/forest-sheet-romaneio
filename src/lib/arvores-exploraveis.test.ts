import { describe, expect, it } from "vitest";
import { categoriaExploravel, filtrarArvoresAutex } from "./arvores-exploraveis";

describe("árvores da AUTEX na Base", () => {
  const arvores = [
    { numero: 1, autex: "A", empresa_id: "E", categoria: "A explorar", volume: 1 },
    { numero: 2, autex: "A", empresa_id: "E", categoria: "Explorável", volume: 2 },
    { numero: 3, autex: "A", empresa_id: "E", categoria: "COMERCIAL", volume: 3 },
    { numero: 4, autex: "A", empresa_id: "E", categoria: "Porta semente", volume: 10 },
    { numero: 5, autex: "A", empresa_id: "E", categoria: "Remanescente", volume: 10 },
    { numero: 6, autex: "A", empresa_id: "E", categoria: "Outras", volume: 10 },
    { numero: 7, autex: "A", empresa_id: "E", categoria: null, volume: 10 },
    { numero: 8, autex: "B", empresa_id: "E", categoria: "Comercial", volume: 10 },
    { numero: 9, autex: "A", empresa_id: "outra", categoria: "Comercial", volume: 10 },
  ];
  it("mostra somente exploráveis e calcula totais apenas sobre a lista filtrada", () => {
    const lista = filtrarArvoresAutex(arvores, "A", "E");
    expect(lista.map(a => a.numero)).toEqual([1, 2, 3]);
    expect(lista.reduce((s, a) => s + a.volume, 0)).toBe(6);
    expect(categoriaExploravel("  EXPLORAVEL  ")).toBe(true);
    expect(categoriaExploravel("a  explorar")).toBe(true);
  });
  it("mostra as demais categorias somente quando solicitado, sem incluir outras AUTEX ou empresas", () => {
    expect(filtrarArvoresAutex(arvores, "A", "E", true).map(a => a.numero)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(filtrarArvoresAutex(arvores, "A", null, true)).toEqual([]);
  });
});
