import { describe, expect, it } from "vitest";
import { estimarInssEmpregado } from "./inss-competencia";

describe("estimativa progressiva do INSS por competência", () => {
  it("calcula faixa e progressão da tabela de 2026", () => {
    expect(estimarInssEmpregado(162100, "2026-01")).toBe(12158);
    expect(estimarInssEmpregado(300000, "2026-12")).toBe(24860);
    expect(estimarInssEmpregado(847555, "2026-12")).toBe(98809);
    expect(estimarInssEmpregado(1000000, "2026-12")).toBe(98809);
  });
  it("não usa a tabela em ano sem valor confirmado", () => {
    expect(estimarInssEmpregado(300000, "2027-01")).toBeNull();
    expect(estimarInssEmpregado(300000, "2025-12")).toBeNull();
    expect(() => estimarInssEmpregado(-1, "2026-01")).toThrow();
  });
});
