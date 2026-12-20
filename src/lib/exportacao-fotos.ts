import { strToU8, zipSync } from "fflate";
import type { PontoRastro } from "./exploracao";
import type { FotoGeorreferenciada } from "./campo-local";
import { rotularRastros } from "./rotulos-rastro";
import { criarFotoMarcada } from "./foto-marcada";

const xml = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!);
const coordenada = (lat: number, lng: number) => `${lng},${lat},0`;
// Caracteres de controle não podem compor nomes seguros de arquivos ZIP.
// eslint-disable-next-line no-control-regex
const nomeSeguro = (nome: string) => nome.replace(/[\\/:*?"<>|\x00-\x1f]/g, "_").replace(/^\.+/, "") || "foto";
const bytesBlob = (blob: Blob) => new Promise<Uint8Array>((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(new Uint8Array(r.result as ArrayBuffer));
  r.onerror = () => reject(r.error);
  r.readAsArrayBuffer(blob);
});
function zipBlob(arquivos: Record<string, Uint8Array>, mime: string) {
  const zipped = zipSync(arquivos, { level: 6 });
  const copia = new Uint8Array(zipped.length); copia.set(zipped);
  return new Blob([copia.buffer], { type: mime });
}

function textoKml(rota: readonly PontoRastro[], fotos: readonly FotoGeorreferenciada[], nome: string) {
  const rastros = rotularRastros(rota);
  const linhas = rastros.filter((r) => r.pontos.length > 1).map((r) =>
    `<Placemark><name>${xml(r.nome)}</name><LineString><tessellate>1</tessellate><coordinates>${r.pontos.map((p) => coordenada(p.lat, p.lng)).join(" ")}</coordinates></LineString></Placemark>`).join("");
  const nomesRastros = new Map(rastros.map((r) => [r.id, r.nome]));
  const marcas = fotos.map((f, i) => {
    const arquivo = f.blobMarcado ? `foto_${String(i + 1).padStart(3, "0")}.jpg` : `foto_${String(i + 1).padStart(3, "0")}_${nomeSeguro(f.nome)}`;
    const rastro = nomesRastros.get(f.rastroId) ?? "Rastro";
    const legenda = `<b>${xml(f.arvoreNumero == null ? (f.explanadaNome ? `Explanada ${f.explanadaNome}` : "Foto de campo") : `Árvore ${f.arvoreNumero}${f.especie ? ` · ${f.especie}` : ""}`)}</b><br/>${xml(rastro)}<br/>${xml(f.capturadaEm)}<br/>${f.lat.toFixed(7)}, ${f.lng.toFixed(7)}<br/>Precisão: ${f.precisao == null ? "não informada" : `${Math.round(f.precisao)} m`}<br/><img src="files/${xml(arquivo)}" width="640"/>`;
    return `<Placemark><name>${xml(f.arvoreNumero == null ? `Foto ${i + 1}` : `Árvore ${f.arvoreNumero}`)}</name><description><![CDATA[${legenda.replace(/\]\]>/g, "]]]]><![CDATA[>")}]]></description><Point><coordinates>${coordenada(f.lat, f.lng)}</coordinates></Point></Placemark>`;
  }).join("");
  return `<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${xml(nome)}</name>${linhas}${marcas}</Document></kml>`;
}

export async function gerarKmzComFotos(rota: readonly PontoRastro[], fotos: readonly FotoGeorreferenciada[], nome: string): Promise<Blob> {
  const nomes = new Map(rotularRastros(rota).map(r => [r.id, r.nome]));
  // Falhar com mensagem clara se uma foto antiga não puder ser marcada:
  // nunca gerar silenciosamente um KMZ com uma foto sem a tarja solicitada.
  const marcadas = await Promise.all(fotos.map(async foto => ({
    ...foto,
    blobMarcado: foto.blobMarcado ?? await criarFotoMarcada(foto, nomes.get(foto.rastroId) ?? "Rastro"),
  })));
  const arquivos: Record<string, Uint8Array> = { "doc.kml": strToU8(textoKml(rota, marcadas, nome)) };
  for (let i = 0; i < marcadas.length; i++) {
    arquivos[`files/foto_${String(i + 1).padStart(3, "0")}.jpg`] = await bytesBlob(marcadas[i]!.blobMarcado);
  }
  return zipBlob(arquivos, "application/vnd.google-earth.kmz");
}

function racional(numerador: number, denominador: number) { return [Math.round(numerador), Math.round(denominador)] as const; }
function dms(valor: number) {
  const absoluto = Math.abs(valor), graus = Math.floor(absoluto), minTotal = (absoluto - graus) * 60;
  const minutos = Math.floor(minTotal), segundos = Math.round((minTotal - minutos) * 60 * 10000);
  return [racional(graus, 1), racional(minutos, 1), racional(segundos, 10000)] as const;
}

/** Insere um APP1 EXIF GPS na cópia JPEG de exportação; o Blob original fica intacto. */
export function incluirExifGps(jpeg: Uint8Array, foto: FotoGeorreferenciada): Uint8Array | null {
  if (jpeg.length < 4 || jpeg[0] !== 0xff || jpeg[1] !== 0xd8 || !(foto.lat >= -90 && foto.lat <= 90 && foto.lng >= -180 && foto.lng <= 180)) return null;
  const data = new Date(foto.capturadaEm);
  const dataExif = Number.isFinite(data.getTime()) ? data.toISOString().slice(0, 10).replace(/-/g, ":") : "1970:01:01";
  const hora = Number.isFinite(data.getTime()) ? [data.getUTCHours(), data.getUTCMinutes(), data.getUTCSeconds()] : [0, 0, 0];
  const dataTexto = new TextEncoder();
  const gpsStart = 26, entryCount = 8, payloadStart = gpsStart + 2 + entryCount * 12 + 4;
  const gpsLatOffset = payloadStart, gpsLngOffset = gpsLatOffset + 24, horaOffset = gpsLngOffset + 24, dataOffset = horaOffset + 24, precisaoOffset = dataOffset + 11;
  const tiff = new Uint8Array(precisaoOffset + 8);
  const v = new DataView(tiff.buffer);
  tiff.set([0x49, 0x49], 0); v.setUint16(2, 42, true); v.setUint32(4, 8, true);
  v.setUint16(8, 1, true); v.setUint16(10, 0x8825, true); v.setUint16(12, 4, true); v.setUint32(14, 1, true); v.setUint32(18, gpsStart, true); v.setUint32(22, 0, true);
  v.setUint16(gpsStart, entryCount, true);
  const add = (i: number, tag: number, type: number, count: number, value: number) => { const o = gpsStart + 2 + i * 12; v.setUint16(o, tag, true); v.setUint16(o + 2, type, true); v.setUint32(o + 4, count, true); if (type === 2 && count <= 4) { v.setUint8(o + 8, value); } else v.setUint32(o + 8, value, true); };
  const ref = (s: string) => s.charCodeAt(0) | (0 << 8);
  add(0, 0x0000, 1, 4, 0); tiff.set([2, 3, 0, 0], gpsStart + 10);
  add(1, 0x0001, 2, 2, ref(foto.lat < 0 ? "S" : "N"));
  add(2, 0x0002, 5, 3, gpsLatOffset);
  add(3, 0x0003, 2, 2, ref(foto.lng < 0 ? "W" : "E"));
  add(4, 0x0004, 5, 3, gpsLngOffset);
  add(5, 0x0007, 5, 3, horaOffset);
  add(6, 0x001d, 2, 11, dataOffset);
  add(7, 0x001f, 5, 1, precisaoOffset);
  v.setUint32(gpsStart + 2 + entryCount * 12, 0, true);
  const writeRatios = (at: number, values: readonly (readonly [number, number])[]) => values.forEach(([n, d], i) => { v.setUint32(at + i * 8, n, true); v.setUint32(at + i * 8 + 4, d || 1, true); });
  writeRatios(gpsLatOffset, dms(foto.lat)); writeRatios(gpsLngOffset, dms(foto.lng)); writeRatios(horaOffset, hora.map((n) => racional(n, 1)));
  tiff.set(dataTexto.encode(`${dataExif}\0`), dataOffset);
  writeRatios(precisaoOffset, [racional(Math.round((foto.precisao ?? 0) * 100), 100)]);
  const exif = new Uint8Array(6 + tiff.length); exif.set(dataTexto.encode("Exif\0\0")); exif.set(tiff, 6);
  const app1 = new Uint8Array(4 + exif.length); app1.set([0xff, 0xe1], 0); new DataView(app1.buffer).setUint16(2, exif.length + 2, false); app1.set(exif, 4);
  const result = new Uint8Array(jpeg.length + app1.length); result.set(jpeg.subarray(0, 2), 0); result.set(app1, 2); result.set(jpeg.subarray(2), 2 + app1.length);
  return result;
}

const csv = (value: unknown) => `"${String(value ?? "").replace(/"/g, '""')}"`;
export async function gerarZipFotosExif(fotos: readonly FotoGeorreferenciada[]): Promise<Blob> {
  const arquivos: Record<string, Uint8Array> = {};
  const linhas = [["foto", "latitude", "longitude", "utm_zona", "utm_hemisferio", "utm_leste", "utm_norte", "precisao_m", "data_hora", "arvore", "especie"]];
  for (let i = 0; i < fotos.length; i++) {
    const f = fotos[i]!;
    const nome = `foto_${String(i + 1).padStart(3, "0")}_${nomeSeguro(f.nome)}`;
    const original = await bytesBlob(f.blob);
    const exif = /image\/jpe?g/i.test(f.mimeType) ? incluirExifGps(original, f) : null;
    arquivos[nome] = exif ?? original;
    linhas.push([nome, f.lat, f.lng, f.utmZona, f.utmHemisferio, f.utmLeste, f.utmNorte, f.precisao, f.capturadaEm, f.arvoreNumero, f.especie, f.explanadaNome].map(csv));
  }
  arquivos["metadados.csv"] = strToU8(linhas.map((l) => l.join(",")).join("\r\n"));
  return zipBlob(arquivos, "application/zip");
}
