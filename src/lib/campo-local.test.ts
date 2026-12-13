import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { guardarFotoLocal, guardarPresencaLocal, listarFotosRastro, listarPresencasLocais } from "./campo-local";

beforeEach(() => indexedDB.deleteDatabase("gestor-florestal-campo-v1"));

describe("persistência local de campo", () => {
  it("isola presenças por empresa e funcionário", async () => {
    await guardarPresencaLocal({ id: "a", empresaId: "e1", funcionarioId: "u1", funcionarioNome: "Ana", data: "2026-12-12", turno: "08h", status: "presente", justificativa: null, criadoEm: "2026-12-12T08:00:00Z", sincronizadaEm: null });
    await guardarPresencaLocal({ id: "b", empresaId: "e2", funcionarioId: "u1", funcionarioNome: "Ana", data: "2026-12-12", turno: "08h", status: "presente", justificativa: null, criadoEm: "2026-12-12T08:00:00Z", sincronizadaEm: null });
    expect(await listarPresencasLocais("e1", "u1")).toHaveLength(1);
    expect(await listarPresencasLocais("e2", "u2")).toEqual([]);
  });
  it("persiste fotografias originais isoladas por empresa, AUTEX e rastro", async () => {
    await guardarFotoLocal({ id: "1", empresaId: "e1", autex: "A", rastroId: "r1", blob: new Blob(["foto"]), nome: "campo.jpg", mimeType: "image/jpeg", lat: -8, lng: -63, utmZona: 20, utmHemisferio: "S", utmLeste: 320000, utmNorte: 9000000, precisao: 5, capturadaEm: "2026-12-12T15:00:00Z", arvoreNumero: 44, especie: "Cedro", explanadaNome: null });
    expect(await listarFotosRastro("e1", "A", "r1")).toHaveLength(1);
    expect(await listarFotosRastro("e1", "B", "r1")).toEqual([]);
    expect(await listarFotosRastro("e2", "A", "r1")).toEqual([]);
  });
});
