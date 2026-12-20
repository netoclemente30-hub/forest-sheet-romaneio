import { describe, expect, it } from "vitest";
import { calcularEstoqueEpi, type MovimentoEpi } from "./epi-estoque";
const entrada: MovimentoEpi = { id: "1", empresaId: "A", epiId: "capacete", quantidade: 10, tipo: "entrada", data: "2026-12-13" };
const entrega: MovimentoEpi = { id: "2", empresaId: "A", epiId: "capacete", quantidade: 2, tipo: "entrega", colaboradorId: "c1", data: "2026-12-13" };
describe("estoque de EPI", () => {
  it("desconta entregas do estoque da empresa", () => expect(calcularEstoqueEpi([entrada, entrega], "A", "capacete")).toBe(8));
  it("não mistura empresas ou itens", () => expect(calcularEstoqueEpi([entrada, { ...entrada, id: "3", empresaId: "B" }, { ...entrada, id: "4", epiId: "luva" }], "A", "capacete")).toBe(10));
  it("rejeita duplicidade, entrega sem colaborador e estoque insuficiente", () => {
    expect(() => calcularEstoqueEpi([entrada, entrada], "A", "capacete")).toThrow(/duplicada/);
    expect(() => calcularEstoqueEpi([entrada, { ...entrega, colaboradorId: "" }], "A", "capacete")).toThrow(/colaborador/);
    expect(() => calcularEstoqueEpi([entrada, { ...entrega, quantidade: 11 }], "A", "capacete")).toThrow(/insuficiente/);
  });
});
