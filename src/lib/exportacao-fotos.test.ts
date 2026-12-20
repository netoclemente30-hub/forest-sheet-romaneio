import "fake-indexeddb/auto";
import { unzipSync, strFromU8 } from "fflate";
import { describe, expect, it, vi } from "vitest";
vi.mock("./foto-marcada", () => ({ criarFotoMarcada: vi.fn(async () => new Blob(["marcada"], { type: "image/jpeg" })) }));
import type { FotoGeorreferenciada } from "./campo-local";
import type { PontoRastro } from "./exploracao";
import { gerarKmzComFotos, gerarZipFotosExif, incluirExifGps } from "./exportacao-fotos";
import { criarFotoMarcada } from "./foto-marcada";

const foto: FotoGeorreferenciada = {
  id: "f1", empresaId: "empresa-1", autex: "A-1", rastroId: "r1", blob: new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])]),
  nome: "campo.jpg", mimeType: "image/jpeg", lat: -8.67868, lng: -63.6456,
  utmZona: 20, utmHemisferio: "S", utmLeste: 320000, utmNorte: 9040000,
  precisao: 5, capturadaEm: "2026-12-12T15:00:00Z", arvoreNumero: 44, especie: "Cedro", explanadaNome: null,
};
const rota: PontoRastro[] = [
  { id: "p1", empresa_id: "empresa-1", autex: "A-1", sessao_id: "r1", lat: -8.67, lng: -63.64, precisao: 5, capturado_em: "2026-12-12T14:00:00Z", user_id: "u1" },
  { id: "p2", empresa_id: "empresa-1", autex: "A-1", sessao_id: "r1", lat: -8.68, lng: -63.65, precisao: 5, capturado_em: "2026-12-12T14:01:00Z", user_id: "u1" },
];
const bytes = (blob: Blob) => new Promise<Uint8Array>((resolve, reject) => {
  const r = new FileReader(); r.onload = () => resolve(new Uint8Array(r.result as ArrayBuffer)); r.onerror = () => reject(r.error); r.readAsArrayBuffer(blob);
});

describe("exportação geográfica de fotografias", () => {
  it("produz KMZ com KML 2.2, trilha simples e marcador/foto na coordenada capturada", async () => {
    const zip = unzipSync(await bytes(await gerarKmzComFotos(rota, [foto], "Manejo")));
    const kml = strFromU8(zip["doc.kml"]!);
    expect(kml).toContain('xmlns="http://www.opengis.net/kml/2.2"');
    expect(kml).toContain("-63.6456,-8.67868,0");
    expect(kml).toContain("<LineString>");
    expect(kml).not.toMatch(/gx:Track|<TimeStamp|<when>/);
    expect(strFromU8(zip["files/foto_001.jpg"]!)).toBe("marcada");
    expect([...await bytes(foto.blob)]).toEqual([0xff, 0xd8, 0xff, 0xd9]);
  });
  it("não exporta foto antiga sem tarja quando a marcação falha", async () => {
    vi.mocked(criarFotoMarcada).mockRejectedValueOnce(new Error("Falha ao marcar"));
    await expect(gerarKmzComFotos(rota, [foto], "Manejo")).rejects.toThrow("Falha ao marcar");
    expect([...await bytes(foto.blob)]).toEqual([0xff, 0xd8, 0xff, 0xd9]);
  });
  it("insere EXIF GPS na cópia JPEG e preserva o arquivo fonte", () => {
    const origem = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    const copia = incluirExifGps(origem, foto)!;
    expect([...copia.slice(0, 4)]).toEqual([0xff, 0xd8, 0xff, 0xe1]);
    expect(new TextDecoder().decode(copia.slice(6, 12))).toBe("Exif\0\0");
    expect([...origem]).toEqual([0xff, 0xd8, 0xff, 0xd9]);
  });
  it("empacota as fotos com EXIF e o CSV de metadados", async () => {
    const zip = unzipSync(await bytes(await gerarZipFotosExif([foto])));
    expect([...zip["foto_001_campo.jpg"]!.slice(0, 4)]).toEqual([0xff, 0xd8, 0xff, 0xe1]);
    expect(strFromU8(zip["metadados.csv"]!)).toContain("-8.67868");
  });
});
