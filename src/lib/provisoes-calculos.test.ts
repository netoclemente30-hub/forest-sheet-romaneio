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

describe("períodos aquisitivos gerenciais", () => {
  it("separa períodos completos, quitados e em aquisição com faltas isoladas", async () => {
    const { periodosAquisitivos } = await import("./provisoes-calculos");
    const presencas = Array.from({ length: 6 }, (_, i) => ({
      empresaId: "a",
      colaboradorId: "x",
      data: `2025-03-0${i + 1}`,
      status: "falta_dia_todo" as const,
    }));
    const periodos = periodosAquisitivos({
      empresaId: "a",
      colaboradorId: "x",
      admissao: "2024-03-15",
      referencia: "2026-03-01",
      periodosQuitados: ["2024-03-15"],
      presencas: [
        ...presencas,
        { empresaId: "b", colaboradorId: "x", data: "2025-03-08", status: "falta_dia_todo" },
      ],
    });
    expect(periodos).toHaveLength(2);
    expect(periodos[0]).toMatchObject({
      completo: true,
      quitado: true,
      faltas: 6,
      diasDireito: 24,
    });
    expect(periodos[1]).toMatchObject({ completo: false, quitado: false, alertaAquisicao: true });
  });
  it("trata admissão no dia 29 de fevereiro e rejeita baixas duplicadas", async () => {
    const { periodosAquisitivos } = await import("./provisoes-calculos");
    const entrada = {
      empresaId: "a",
      colaboradorId: "x",
      admissao: "2024-02-29",
      referencia: "2025-02-27",
      presencas: [],
      periodosQuitados: [],
    };
    expect(periodosAquisitivos(entrada)[0]).toMatchObject({
      fim: "2025-02-27",
      completo: true,
      avos: 12,
    });
    expect(() =>
      periodosAquisitivos({ ...entrada, periodosQuitados: ["2024-02-29", "2024-02-29"] }),
    ).toThrow(/duplicado/);
  });
});

describe("estimativas de férias e acerto", () => {
  it("separa abono do gozo e não estima INSS sem tabela", async () => {
    const { estimarFerias } = await import("./provisoes-calculos");
    const r = estimarFerias({
      salarioCentavos: 300000,
      diasDireito: 30,
      abono: true,
      competencia: "2026-12",
    });
    expect(r).toMatchObject({
      diasGozo: 20,
      diasAbono: 10,
      gozo: 200000,
      abono: 100000,
      tercoGozo: 66667,
      tercoAbono: 33333,
    });
    expect(
      estimarFerias({
        salarioCentavos: 300000,
        diasDireito: 30,
        abono: false,
        competencia: "2027-01",
      }).liquido,
    ).toBeNull();
  });
  it("separa multa FGTS e retira proporcionais na justa causa", async () => {
    const { estimarAcerto } = await import("./provisoes-calculos");
    const entrada = {
      saldoSalario: 10000,
      decimoProporcional: 20000,
      feriasCompletas: 30000,
      feriasProporcionais: 6000,
      fgtsEstimado: 50000,
    };
    expect(estimarAcerto({ ...entrada, motivo: "sem_justa_causa" })).toMatchObject({
      bruto: 78000,
      multa: 20000,
    });
    expect(estimarAcerto({ ...entrada, motivo: "acordo" }).multa).toBe(10000);
    expect(estimarAcerto({ ...entrada, motivo: "justa_causa" })).toMatchObject({
      decimo: 0,
      feriasProporcionais: 0,
      multa: 0,
      bruto: 50000,
    });
  });
});

describe("proteções de dados para férias", () => {
  it("rejeita falta integral e justificada no mesmo dia em vez de baixar sem conferência", () => {
    expect(() =>
      contarFaltasIntegrais(
        [
          { data: "2026-02-01", status: "falta_dia_todo" },
          { data: "2026-02-01", status: "falta_justificada" },
        ],
        "2026-01-01",
        "2026-12-31",
      ),
    ).toThrow(/contraditórias/);
  });
  it("não conta presenças de outro colaborador da mesma empresa", async () => {
    const { periodosAquisitivos } = await import("./provisoes-calculos");
    const periodos = periodosAquisitivos({
      empresaId: "empresa-a",
      colaboradorId: "pessoa-a",
      admissao: "2026-01-01",
      referencia: "2026-02-28",
      periodosQuitados: [],
      presencas: [
        {
          empresaId: "empresa-a",
          colaboradorId: "pessoa-b",
          data: "2026-01-15",
          status: "falta_dia_todo",
        },
      ],
    });
    expect(periodos[0]?.faltas).toBe(0);
  });
});
