import { describe, expect, it } from "vitest";
import { autorizacaoConfirmada, notasDoRomaneio, type NotaVinculada } from "./nfe-romaneio";

describe("notas fiscais do romaneio", () => {
  it("retorna apenas notas vinculadas ao romaneio e à empresa", () => {
    const nota: NotaVinculada = { id: "1", empresa_id: "a", origem: "toras/r1", numero: "15", serie: "1", status: "authorized", ambiente: "homologacao", mensagem: null };
    expect(autorizacaoConfirmada(nota)).toBe(true);
    expect(autorizacaoConfirmada({ ...nota, status: "rejected" })).toBe(false);
    expect(autorizacaoConfirmada({ ...nota, status: "canceled" })).toBe(false);
    expect(autorizacaoConfirmada({ ...nota, numero: null })).toBe(false);
    expect(autorizacaoConfirmada({ ...nota, mensagem: "ALERTA: ambiente diferente" })).toBe(false);
    expect(notasDoRomaneio([nota, { ...nota, id: "2", empresa_id: "b" }, { ...nota, id: "3", origem: "toras/r2" }, { ...nota, id: "4", origem: null }], "a", "r1")).toEqual([nota]);
  });
});
