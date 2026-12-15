import { describe, expect, it } from "vitest";
import { categoriaExploravel, filtrarArvoresAutex } from "./arvores-exploraveis";
import { lerBase } from "./import-base";
import { resumoBase } from "./filtros-base";
import { ROTULO_CLASSIFICACAO } from "./engenheiro/inventario";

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
  it.each(["Corte", "CORTE", "  corte  "])("reconhece %s como explorável", (categoria) => {
    expect(categoriaExploravel(categoria)).toBe(true);
  });
  it.each(["Porta-semente", "Remanescente", "Proibida / APP", "Não corte", "", null, undefined])("não libera a categoria %s", (categoria) => {
    expect(categoriaExploravel(categoria)).toBe(false);
  });
  it("inclui Corte importado do Engenheiro na ficha e nos totais sem cruzar empresa ou AUTEX", () => {
    const importadas = [...lerBase([
      ["Número", "Espécie", "Categoria", "Volume", "AUTEX"],
      [10, "Jatobá", ROTULO_CLASSIFICACAO.CORTE, "3,5", "A"],
      [11, "Jatobá", ROTULO_CLASSIFICACAO.PORTA_SEMENTE, 8, "A"],
      [12, "Jatobá", ROTULO_CLASSIFICACAO.REMANESCENTE, 9, "A"],
      [13, "Jatobá", ROTULO_CLASSIFICACAO.PROIBIDA_APP, 10, "A"],
      [14, "Jatobá", ROTULO_CLASSIFICACAO.CORTE, 20, "B"],
    ]).values()].map(a => ({ ...a, empresa_id: "E" }));
    const dados = [...importadas, { ...importadas[0]!, numero: 15, empresa_id: "outra" }];
    const ficha = filtrarArvoresAutex(dados, "A", "E");
    expect(ficha.map(a => a.numero)).toEqual([10]);
    expect(ficha.reduce((s, a) => s + (a.volume ?? 0), 0)).toBe(3.5);
    expect(resumoBase(filtrarArvoresAutex(dados, "A", "E", true))).toEqual({ quantidade: 1, censo: 4, volume: 3.5 });
    expect(dados[0]?.categoria).toBe("Corte");
  });
});
