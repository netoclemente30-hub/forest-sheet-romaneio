import { describe, expect, it } from "vitest";
import type { PresencaLocal } from "./campo-local";
import { resumirPresencas } from "./resumo-presenca";

const registro = (
  data: string,
  turno: "08h" | "14h",
  status: PresencaLocal["status"] = "presente",
): PresencaLocal => ({
  id: `${data}-${turno}`,
  empresaId: "empresa",
  funcionarioId: "usuario",
  funcionarioNome: "Ana",
  colaboradorId: "ana",
  data,
  turno,
  status,
  justificativa: null,
  criadoEm: "2026-12-01T00:00:00Z",
  sincronizadaEm: "2026-12-01T00:00:00Z",
});
const resumo = (itens: PresencaLocal[]) => resumirPresencas(itens, "empresa", "ana", "2026-12");
describe("resumo de presença por turno", () => {
  it("conta dois turnos como um dia e um turno como meio período", () => {
    expect(
      resumo([
        registro("2026-12-01", "08h"),
        registro("2026-12-01", "14h"),
        registro("2026-12-02", "08h"),
      ]),
    ).toMatchObject({ diasTrabalhados: 1, meiosPeriodos: 1, periodosSemApontamento: 1, faltas: 0 });
  });
  it("não considera ausência de registro como falta e separa justificadas", () => {
    expect(resumo([registro("2026-12-01", "08h", "falta_justificada")])).toMatchObject({
      faltas: 0,
      justificadas: 1,
      periodosSemApontamento: 1,
    });
    expect(resumo([])).toMatchObject({ faltas: 0, periodosSemApontamento: 0 });
  });
  it("avisa pendências e dados contraditórios sem somá-los", () => {
    const a = { ...registro("2026-12-01", "08h", "falta_dia_todo"), sincronizadaEm: null };
    expect(resumo([a, registro("2026-12-01", "14h")])).toMatchObject({
      faltas: 0,
      pendentes: 1,
      inconsistencias: ["2026-12-01"],
    });
    expect(resumo([a, a]).inconsistencias).toEqual(["2026-12-01"]);
  });
  it("filtra empresa, colaborador e mês", () => {
    expect(
      resumo([
        { ...registro("2026-12-01", "08h"), empresaId: "outra" },
        { ...registro("2026-12-01", "14h"), colaboradorId: "outro" },
        registro("2026-11-01", "08h"),
      ]).diasTrabalhados,
    ).toBe(0);
  });
});
