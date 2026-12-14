import { describe, expect, it } from "vitest";
import { fechamentoDuplicado } from "./duplicidade-fechamento";
const registro = {
  id: "1",
  empresa_id: "a",
  data: "2026-12-25",
  detalhes: { tipo_registro: "folha", colaborador_id: "x" },
};
describe("duplicidade gerencial", () => {
  it("identifica o mesmo colaborador e competência sem misturar empresas", () => {
    expect(fechamentoDuplicado([registro], "a", "x", "2026-12")).toBe(true);
    expect(fechamentoDuplicado([registro], "b", "x", "2026-12")).toBe(false);
    expect(fechamentoDuplicado([registro], "a", "x", "2026-11")).toBe(false);
    expect(fechamentoDuplicado([registro], "a", "x", "2026-12", "1")).toBe(false);
  });
  it("não associa registros antigos sem identidade por suposição", () => {
    expect(fechamentoDuplicado([{ ...registro, detalhes: null }], "a", "x", "2026-12")).toBe(false);
  });
});
