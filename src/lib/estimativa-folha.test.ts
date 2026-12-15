import { describe, expect, it } from "vitest";
import { estimarEncargosFolha } from "./estimativa-folha";
describe("estimativa gerencial de encargos", () => {
  it("calcula INSS progressivo e FGTS patronal separadamente", () => {
    expect(estimarEncargosFolha(300000, "2026-12", "clt")).toEqual({
      inssCentavos: 24860,
      fgtsCentavos: 24000,
      exigeConferencia: false,
    });
    expect(estimarEncargosFolha(300000, "2026-12", "aprendiz").fgtsCentavos).toBe(6000);
  });
  it("não inventa tabela fora da competência nem aplica CLT a outro vínculo", () => {
    expect(estimarEncargosFolha(300000, "2027-01", "clt")).toMatchObject({
      inssCentavos: null,
      exigeConferencia: true,
    });
    expect(estimarEncargosFolha(300000, "2026-12", "outro")).toMatchObject({
      inssCentavos: null,
      fgtsCentavos: null,
      exigeConferencia: true,
    });
  });
});
