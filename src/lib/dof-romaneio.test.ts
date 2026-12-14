import { describe, expect, it } from "vitest";
import { criarFila, type FilaStore, type ItemFila } from "./offline/fila";
import { dofDaTora, pendenciaDof, projetarDofs, type DofRomaneio } from "./dof-romaneio";

const base: DofRomaneio = { empresa_id: "a", romaneio_id: "carga", numero: "DOF-1", alterado_em: "2026-12-14", alterado_por: "u" };
const log = { acao: "DOF informado", detalhe: "carga", user_email: null, lat: null, lng: null, criado_em: "2026-12-14" };
describe("DOF no romaneio e nas toras", () => {
  it("mostra pendência apenas com nota autorizada e sem número", () => {
    expect(pendenciaDof(true, undefined)).toBe(true);
    expect(pendenciaDof(false, undefined)).toBe(false);
    expect(pendenciaDof(true, base)).toBe(false);
  });
  it("vincula somente pelo identificador da carga e empresa", () => {
    expect(dofDaTora([base], "a", "carga")?.numero).toBe("DOF-1");
    expect(dofDaTora([base], "b", "carga")).toBeUndefined();
    expect(dofDaTora([base], "a", null)).toBeUndefined();
    expect(dofDaTora([base], "a", "antiga")).toBeUndefined();
  });
  it("mantém intenção offline, anterior e erros sem misturar empresas", async () => {
    const mapa = new Map<string, ItemFila>();
    const store: FilaStore = { all: async () => [...mapa.values()], put: async i => { mapa.set(i.id, i); }, del: async id => { mapa.delete(id); } };
    const fila = criarFila(store);
    const item = await fila.enfileirar({ tipo: "dof_romaneio", empresa_id: "a", romaneio_id: "carga", numero: "DOF-2", anterior: "DOF-1", operacao: "op", log });
    expect(projetarDofs([base], await fila.listar(), "a")[0]).toMatchObject({ numero: "DOF-2", pendente: true });
    expect(projetarDofs([base], await fila.listar(), "b")).toEqual([]);
    await fila.marcarErro(item.id, "conflito");
    expect(projetarDofs([base], await fila.listar(), "a")[0]).toMatchObject({ numero: "DOF-2", erro: "conflito" });
    expect((await fila.listar())[0]?.op).toMatchObject({ anterior: "DOF-1", operacao: "op" });
    expect(base.numero).toBe("DOF-1");
  });
});
