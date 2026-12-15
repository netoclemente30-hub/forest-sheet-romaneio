import { describe, it, expect } from "vitest";
import {
  avosDecimoTerceiro,
  contarFaltasIntegrais,
  diasFeriasPorFaltas,
  estimarDecimoTerceiro,
} from "./provisoes-calculos";

describe("provisões: base de cálculos gerenciais", () => {
  it("conta apenas meses com pelo menos 15 dias de vínculo", () => {
    expect(avosDecimoTerceiro("2026-02-15", "2026-12-31")).toBe(10);
    expect(avosDecimoTerceiro("2026-02-14", "2026-12-31")).toBe(11);
    expect(avosDecimoTerceiro("2026-12-20", "2026-12-31")).toBe(0);
    expect(avosDecimoTerceiro("2026-01-01", "2026-12-31")).toBe(12);
    expect(() => avosDecimoTerceiro("2026-02-30", "2026-12-31")).toThrow();
  });
  it.each([
    [0, 30],
    [5, 30],
    [6, 24],
    [14, 24],
    [15, 18],
    [23, 18],
    [24, 12],
    [32, 12],
    [33, 0],
  ])("%i faltas dão %i dias", (faltas, dias) => {
    expect(diasFeriasPorFaltas(faltas)).toBe(dias);
  });
  it("não conta dois turnos como duas faltas ou faltas justificadas", () => {
    expect(
      contarFaltasIntegrais(
        [
          { data: "2026-01-02", status: "falta_dia_todo" },
          { data: "2026-01-02", status: "falta_dia_todo" },
          { data: "2026-01-03", status: "falta_justificada" },
        ],
        "2026-01-01",
        "2026-12-31",
      ),
    ).toBe(1);
  });
  it("estima 13º, desconta adiantamento e rejeita tabela desconhecida", () => {
    const r = estimarDecimoTerceiro(300000, 12, 150000, "2026-12");
    expect(r.brutoCentavos).toBe(300000);
    expect(r.saldoCentavos).toBe(300000 - r.inssCentavos! - 150000);
    expect(estimarDecimoTerceiro(300000, 12, 0, "2027-12").saldoCentavos).toBeNull();
  });
});
