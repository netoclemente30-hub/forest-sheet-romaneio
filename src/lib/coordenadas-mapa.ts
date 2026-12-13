import proj4 from "proj4";
import type { Coordenada } from "./exploracao";

export type CoordenadaUTM = { zona: number; hemisferio: "N" | "S"; leste: number; norte: number };

/** Converte WGS84 do GPS para UTM SIRGAS 2000 (GRS80), na zona da longitude. */
export function converterParaUTMSirgas2000(ponto: Pick<Coordenada, "lat" | "lng">): CoordenadaUTM | null {
  const { lat, lng } = ponto;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -80 || lat > 84 || lng < -180 || lng > 180) return null;
  const zona = Math.min(60, Math.max(1, Math.floor((lng + 180) / 6) + 1));
  const hemisferio = lat < 0 ? "S" : "N";
  const projecao = `+proj=utm +zone=${zona}${hemisferio === "S" ? " +south" : ""} +ellps=GRS80 +units=m +no_defs`;
  const [leste, norte] = proj4("EPSG:4326", projecao, [lng, lat]);
  return { zona, hemisferio, leste, norte };
}

export function rumoGraus(origem: Pick<Coordenada, "lat" | "lng">, destino: Pick<Coordenada, "lat" | "lng">): number {
  const rad = Math.PI / 180;
  const lat1 = origem.lat * rad, lat2 = destino.lat * rad;
  const dLng = (destino.lng - origem.lng) * rad;
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
}
