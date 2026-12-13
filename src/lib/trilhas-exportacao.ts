import type { PontoRastro } from "./exploracao";

const xml = (s: string) => s.replace(/[<>&'\"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!);
const coord = (p: Pick<PontoRastro, "lat" | "lng">) => `${p.lng},${p.lat},0`;
const quando = (p: Pick<PontoRastro, "capturado_em">) => {
  const n = Date.parse(p.capturado_em);
  return Number.isFinite(n) ? new Date(n).toISOString() : null;
};

export function gerarGpx(pontos: readonly PontoRastro[], nome: string): Blob {
  const trkpts = pontos.map((p) => `      <trkpt lat="${p.lat}" lon="${p.lng}">${quando(p) ? `<time>${quando(p)}</time>` : ""}</trkpt>`).join("\n");
  return new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Gestor Florestal" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>${xml(nome)}</name><trkseg>\n${trkpts}\n    </trkseg></trk></gpx>`], { type: "application/gpx+xml" });
}

export function gerarKml(pontos: readonly PontoRastro[], nome: string): Blob {
  const placemarks = pontos.map((p, i) => `<Placemark><name>Ponto ${i + 1}</name>${quando(p) ? `<TimeStamp><when>${quando(p)}</when></TimeStamp>` : ""}<Point><coordinates>${coord(p)}</coordinates></Point></Placemark>`).join("");
  const linha = pontos.length > 1 ? `<Placemark><name>${xml(nome)}</name><LineString><tessellate>1</tessellate><coordinates>${pontos.map(coord).join(" ")}</coordinates></LineString></Placemark>` : "";
  return new Blob([`<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${xml(nome)}</name>${linha}${placemarks}</Document></kml>`], { type: "application/vnd.google-earth.kml+xml" });
}
