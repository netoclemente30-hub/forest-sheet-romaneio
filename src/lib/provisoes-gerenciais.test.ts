import { describe, expect, it } from "vitest";
import { calcularProvisaoConferida, calcularRescisaoConferida, type ProvisaoEntrada, type RescisaoEntrada } from "./provisoes-gerenciais";
const valores = { decimo_terceiro: 10000, ferias: 10000, terco_ferias: 3333, fgts: 0, outros: 0 };
const base: ProvisaoEntrada = { empresaId: "e1", colaboradorId: "c1", competencia: "2026-12", vinculo: "clt", periodoInicio: "2026-12-01", periodoFim: "2026-12-31", mensal: valores, acumuladoAnterior: valores, baixas: [{ id: "b1", tipo: "ferias", valorCentavos: 5000 }] };
describe("provisões conferidas", () => {
  it("separa valores mensais, acumulados e baixas", () => {
    const r = calcularProvisaoConferida(base);
    expect(r.itens.find(i => i.tipo === "ferias")).toEqual({ tipo: "ferias", mensal: 10000, baixado: 5000, acumulado: 15000 });
    expect(r.aviso).toContain("validados pelo contador");
  });
  it("bloqueia duplicidade e valores que excedem a provisão", () => {
    expect(() => calcularProvisaoConferida({ ...base, baixas: [...base.baixas, ...base.baixas] })).toThrow(/duplicado/);
    expect(() => calcularProvisaoConferida({ ...base, baixas: [{ id: "x", tipo: "ferias", valorCentavos: 99999 }] })).toThrow(/excedem/);
  });
  it("exige identificação e vínculo mesmo para registros antigos", () => {
    expect(() => calcularProvisaoConferida({ ...base, empresaId: "" })).toThrow();
    expect(() => calcularProvisaoConferida({ ...base, vinculo: "outro" })).toThrow();
    expect(() => calcularProvisaoConferida({ ...base, vinculo: "nao_informado" })).toThrow();
  });
});
describe("rescisão gerencial conferida", () => {
  const entrada: RescisaoEntrada = { empresaId: "e1", colaboradorId: "c1", competencia: "2026-12", vinculo: "outro", descricaoVinculo: "Prestação de serviços", motivo: "Fim do contrato", dataAdmissao: "2026-01-01", dataDesligamento: "2026-12-20", avisoPrevio: "Conferido", verbas: [{ id: "v", descricao: "Valor contratado", valorCentavos: 300000 }], descontos: [{ id: "q", descricao: "Adiantamento", valorCentavos: 100000 }] };
  it("soma apenas rubricas informadas, inclusive para outro vínculo", () => expect(calcularRescisaoConferida(entrada)).toMatchObject({ verbas: 300000, descontos: 100000, liquido: 200000 }));
  it("rejeita duplicidade e informações essenciais ausentes", () => {
    expect(() => calcularRescisaoConferida({ ...entrada, descontos: [...entrada.descontos, ...entrada.descontos] })).toThrow(/duplicado/);
    expect(() => calcularRescisaoConferida({ ...entrada, motivo: "" })).toThrow();
  });
});
