import { describe, expect, it } from "vitest";
import { gerarGpx, gerarKml } from "./trilhas-exportacao";

const pontos = [
  { id: "1", empresa_id: "e1", autex: "a&b", sessao_id: "s", lat: -8, lng: -63, precisao: 5, capturado_em: "2026-12-12T15:00:00Z", user_id: "u" },
  { id: "2", empresa_id: "e1", autex: "a&b", sessao_id: "s", lat: -8.1, lng: -63.1, precisao: 6, capturado_em: "2026-12-12T15:01:00Z", user_id: "u" },
];
const texto = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(reader.error);
  reader.readAsText(blob);
});

describe("exportação local de trilhas", () => {
  it("gera GPX com sequência e horários", async () => {
    const xml = await texto(gerarGpx(pontos, "Autex & manejo"));
    expect(xml).toContain("<name>Autex &amp; manejo</name>");
    expect(xml.indexOf('lat="-8"')).toBeLessThan(xml.indexOf('lat="-8.1"'));
    expect(xml).toContain("2026-12-12T15:00:00.000Z");
  });
  it("gera KML 2.2 com linha e marcadores georreferenciados", async () => {
    const xml = await texto(gerarKml(pontos, "Trilha"));
    expect(xml).toContain('xmlns="http://www.opengis.net/kml/2.2"');
    expect(xml).toContain("-63,-8,0 -63.1,-8.1,0");
    expect(xml).toContain("<TimeStamp><when>2026-12-12T15:01:00.000Z</when></TimeStamp>");
  });
});
