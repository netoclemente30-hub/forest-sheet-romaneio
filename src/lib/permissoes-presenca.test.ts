import { describe, expect, it } from "vitest";
import { podeOperarPresenca, rotaPermitida, type Papel } from "./funcoes";

describe("permissão de presença na interface", () => {
  it("permite somente administrador geral e os dois gerentes", () => {
    for (const papel of ["superadmin", "gerente_escritorio", "gerente_patio"] as Papel[]) {
      expect(podeOperarPresenca(papel)).toBe(true);
      expect(rotaPermitida(papel, "/presenca")).toBe(true);
    }
    for (const papel of [
      "admin_empresa",
      "cortador",
      "tratorista",
      "romaneador",
      "motorista",
      "engenheiro",
      "sem_funcao",
    ] as Papel[]) {
      expect(podeOperarPresenca(papel)).toBe(false);
      expect(rotaPermitida(papel, "/presenca")).toBe(false);
    }
  });
});
