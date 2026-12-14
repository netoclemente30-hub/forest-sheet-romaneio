import { describe, expect, it } from "vitest";
import { consultarRomaneioDaTora } from "./consulta-romaneio-tora";
import { projetarDados } from "./offline/projecao";
import type { ItemFila } from "./offline/fila";

const tora = { carregada: true, romaneio_id: "carga", empresa_id: "a" };
const romaneio = { id: "carga", empresa_id: "a" };
describe("consulta do romaneio da tora", () => {
  it("abre vínculo explícito da empresa mesmo offline", () => {
    expect(consultarRomaneioDaTora(tora, [romaneio], "a", true, false)).toEqual({ id: "carga" });
  });
  it("encontra a carga projetada na fila offline da mesma empresa", () => {
    const item: ItemFila = { id: "operacao", criadoEm: 1, op: { tipo: "romaneio_salvar", empresa_id: "a", cab: { placa: "ABC", motorista: "M", julieta: "", cpf: "", data: "2026-12-14" }, plaquetas: [10], total_volume: 1, qtd_toras: 1 } };
    const toras = projetarDados("toras", [{ empresa_id: "a", plaqueta: 10, carregada: false, romaneio_id: null as string | null }], [item], "a");
    const cargas = projetarDados<{ id: string; empresa_id: string }>("romaneios", [], [item], "a");
    expect(consultarRomaneioDaTora(toras[0]!, cargas, "a", true, false)).toEqual({ id: "operacao" });
  });
  it("não deduz vínculo antigo ausente", () => {
    expect(consultarRomaneioDaTora({ ...tora, romaneio_id: null }, [romaneio], "a", true, true)).toHaveProperty("erro");
  });
  it("não abre dados de outra empresa ou sem permissão", () => {
    expect(consultarRomaneioDaTora(tora, [{ ...romaneio, empresa_id: "b" }], "a", true, true)).toHaveProperty("erro");
    expect(consultarRomaneioDaTora(tora, [romaneio], "b", true, true)).toHaveProperty("erro");
    expect(consultarRomaneioDaTora(tora, [romaneio], "a", false, true)).toHaveProperty("erro");
  });
  it("orienta a conectar quando a carga não está salva offline", () => {
    expect(consultarRomaneioDaTora(tora, [], "a", true, false)).toEqual({ erro: expect.stringContaining("Conecte") });
  });
});
