import { describe, expect, it } from "vitest";
import { converterParaUTMSirgas2000, rumoGraus } from "./coordenadas-mapa";

describe("coordenadas para o mapa de manejo", () => {
  it("escolhe automaticamente a zona UTM e projeta em SIRGAS 2000", () => {
    const utm = converterParaUTMSirgas2000({ lat: -8.67868, lng: -63.6456 });
    expect(utm?.zona).toBe(20);
    expect(utm?.hemisferio).toBe("S");
    expect(utm?.leste).toBeGreaterThan(200_000);
    expect(utm?.norte).toBeGreaterThan(9_000_000);
    expect(converterParaUTMSirgas2000({ lat: 91, lng: 0 })).toBeNull();
  });
  it.each([[0, 90], [90, 180], [180, 270], [270, 0]])("calcula rumo cardinal %i°", (esperado, ignorado) => {
    const destino = [{ lat: 1, lng: 0 }, { lat: 0, lng: 1 }, { lat: -1, lng: 0 }, { lat: 0, lng: -1 }][esperado / 90]!;
    expect(rumoGraus({ lat: 0, lng: 0 }, destino)).toBeCloseTo(esperado, 4);
  });
});
