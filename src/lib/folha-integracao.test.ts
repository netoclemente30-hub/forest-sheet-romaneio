import { describe, expect, it } from "vitest";
import { calcularFaltasGerenciais } from "./faltas-gerenciais";
import { calcularFechamento, type PresencaFechamento } from "./fechamento-gerencial";
import { estimarEncargosFolha } from "./estimativa-folha";

const identidade = {
  empresaId: "empresa-a",
  colaboradorId: "colaborador-a",
  competencia: "2026-12",
};
const presenca = (
  id: string,
  data: string,
  status: PresencaFechamento["status"],
  empresaId = identidade.empresaId,
): PresencaFechamento => ({
  ...identidade,
  id,
  data,
  competencia: data.slice(0, 7),
  status,
  empresaId,
  turno: "08h",
  sincronizada: true,
});

describe("integração do cálculo gerencial", () => {
  it("combina faltas, DSR e encargos na competência sem incluir outra empresa", () => {
    const faltas = calcularFaltasGerenciais({
      identidade,
      valorDiaCentavos: 10000,
      dsr: { habilitado: true },
      presencas: [
        presenca("1", "2026-12-01", "falta_dia_todo"),
        presenca("2", "2026-12-02", "falta_justificada"),
        presenca("3", "2026-12-03", "falta_dia_todo", "empresa-b"),
      ],
    });
    const encargos = estimarEncargosFolha(300000, identidade.competencia, "clt");
    expect(encargos.inssCentavos).not.toBeNull();
    const folha = calcularFechamento({
      ...identidade,
      salarioCentavos: 300000,
      adicionaisCentavos: 0,
      presencas: [],
      pagamentos: [],
      descontos: [
        { descricao: "INSS estimado", valorCentavos: encargos.inssCentavos! },
        { descricao: "Faltas", valorCentavos: faltas.descontoFaltasCentavos },
        { descricao: "DSR", valorCentavos: faltas.descontoDsrCentavos! },
      ],
    });
    expect(faltas).toMatchObject({
      diasInteiros: 1,
      justificadas: 1,
      descontoFaltasCentavos: 10000,
      descontoDsrCentavos: 10000,
    });
    expect(folha.saldoCentavos).toBe(300000 - encargos.inssCentavos! - 20000);
  });

  it("identifica presenças contraditórias antes de montar o fechamento", () => {
    expect(() =>
      calcularFaltasGerenciais({
        identidade,
        valorDiaCentavos: 10000,
        presencas: [
          presenca("1", "2026-12-01", "falta_dia_todo"),
          presenca("2", "2026-12-01", "falta_justificada"),
        ],
      }),
    ).toThrow(/contraditórias/);
  });
});
