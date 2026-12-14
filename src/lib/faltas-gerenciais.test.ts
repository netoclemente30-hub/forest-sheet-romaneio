import { describe, expect, it } from "vitest";
import { calcularFaltasGerenciais, type RegraFaltas } from "./faltas-gerenciais";
import type { PresencaFechamento } from "./fechamento-gerencial";
const identidade = { empresaId: "e1", colaboradorId: "c1", competencia: "2026-12" };
const p = (data: string, status: PresencaFechamento["status"]): PresencaFechamento => ({
  ...identidade,
  id: data,
  data,
  turno: "08h",
  status,
  sincronizada: true,
});
const entrada = (presencas: PresencaFechamento[]): RegraFaltas => ({
  identidade,
  valorDiaCentavos: 10000,
  presencas,
});
describe("estimativa de faltas por colaborador", () => {
  it("desconta falta, meio dia e não desconta falta justificada", () => {
    const r = calcularFaltasGerenciais(
      entrada([
        p("2026-12-01", "falta_dia_todo"),
        p("2026-12-02", "meio_dia"),
        p("2026-12-03", "falta_justificada"),
      ]),
    );
    expect(r).toMatchObject({
      meiosDias: 3,
      diasInteiros: 1,
      meiosDiasSomente: 1,
      justificadas: 1,
      descontoFaltasCentavos: 15000,
      descontoDsrCentavos: null,
      dsrExigeConferencia: true,
    });
  });
  it("deduz um DSR por domingo em mês corrente, incluindo falta na semana do mês anterior", () => {
    const ausencias = [
      p("2026-12-01", "falta_dia_todo"),
      p("2026-12-03", "falta_dia_todo"),
      p("2026-12-08", "meio_dia"),
      p("2026-12-09", "falta_justificada"),
      { ...p("2026-11-30", "falta_dia_todo"), competencia: "2026-11" },
    ];
    const resultado = calcularFaltasGerenciais({
      ...entrada(ausencias),
      dsr: { habilitado: true },
    });
    expect(resultado).toMatchObject({
      descontoFaltasCentavos: 25000,
      descontoDsrCentavos: 10000,
      domingosDsr: ["2026-12-06"],
    });
    expect(
      calcularFaltasGerenciais({ ...entrada(ausencias), dsr: { habilitado: false } })
        .descontoDsrCentavos,
    ).toBe(0);
    expect(
      calcularFaltasGerenciais({
        ...entrada(ausencias),
        dsr: { habilitado: true, incluirMeioDia: true },
      }).descontoDsrCentavos,
    ).toBe(20000);
  });
  it("ignora outra empresa e identifica pendência offline", () => {
    const r = calcularFaltasGerenciais(
      entrada([
        { ...p("2026-12-01", "falta_dia_todo"), empresaId: "e2" },
        { ...p("2026-12-02", "meio_dia"), sincronizada: false },
      ]),
    );
    expect(r).toMatchObject({ descontoFaltasCentavos: 5000, pendentesSincronizacao: 1 });
  });
  it("rejeita registros contraditórios e datas inválidas", () => {
    expect(() =>
      calcularFaltasGerenciais(
        entrada([p("2026-12-01", "falta_justificada"), p("2026-12-01", "falta_dia_todo")]),
      ),
    ).toThrow(/contraditórias/);
    expect(() => calcularFaltasGerenciais(entrada([p("2026-12-32", "falta_dia_todo")]))).toThrow(
      /Data/,
    );
  });
});
