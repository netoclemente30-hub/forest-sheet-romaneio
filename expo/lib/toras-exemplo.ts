import { volumeTora, type MedidasTora } from "./volume";

export type Origem = "manejo" | "serraria";

export type Tora = MedidasTora & {
  id: string;
  plaqueta: number;
  especie: string;
  nomeCientifico: string;
  arvore: number;
  secao: string | null;
  autex: string;
  origem: Origem;
  volume: number;
};

type Base = Omit<Tora, "id" | "volume">;

// Toras fictícias, só para apresentar o pátio antes do acesso da empresa.
const base: Base[] = [
  { plaqueta: 201, especie: "Angelim-pedra", nomeCientifico: "Hymenolobium petraeum", arvore: 353, secao: "A", autex: "10.458/2026", origem: "manejo", dTopo1: 52, dTopo2: 54, dPe1: 58, dPe2: 61, comprimento: 6.6 },
  { plaqueta: 202, especie: "Angelim-pedra", nomeCientifico: "Hymenolobium petraeum", arvore: 353, secao: "B", autex: "10.458/2026", origem: "manejo", dTopo1: 47, dTopo2: 49, dPe1: 52, dPe2: 54, comprimento: 5.8 },
  { plaqueta: 203, especie: "Cumaru", nomeCientifico: "Dipteryx odorata", arvore: 117, secao: "A", autex: "10.458/2026", origem: "manejo", dTopo1: 61, dTopo2: 63, dPe1: 68, dPe2: 70, comprimento: 7.2 },
  { plaqueta: 204, especie: "Jatobá", nomeCientifico: "Hymenaea courbaril", arvore: 48, secao: null, autex: "10.458/2026", origem: "serraria", dTopo1: 55, dTopo2: 57, dPe1: 62, dPe2: 64, comprimento: 6.1 },
  { plaqueta: 205, especie: "Maçaranduba", nomeCientifico: "Manilkara huberi", arvore: 221, secao: "A", autex: "10.458/2026", origem: "manejo", dTopo1: 66, dTopo2: 68, dPe1: 72, dPe2: 75, comprimento: 8.0 },
  { plaqueta: 311, especie: "Ipê-amarelo", nomeCientifico: "Handroanthus serratifolius", arvore: 12, secao: "A", autex: "11.902/2026", origem: "serraria", dTopo1: 44, dTopo2: 46, dPe1: 50, dPe2: 51, comprimento: 5.2 },
  { plaqueta: 312, especie: "Ipê-amarelo", nomeCientifico: "Handroanthus serratifolius", arvore: 12, secao: "B", autex: "11.902/2026", origem: "serraria", dTopo1: 40, dTopo2: 41, dPe1: 44, dPe2: 46, comprimento: 4.6 },
  { plaqueta: 313, especie: "Cedrinho", nomeCientifico: "Erisma uncinatum", arvore: 89, secao: "A", autex: "11.902/2026", origem: "manejo", dTopo1: 70, dTopo2: 73, dPe1: 78, dPe2: 80, comprimento: 7.5 },
  { plaqueta: 314, especie: "Cumaru", nomeCientifico: "Dipteryx odorata", arvore: 140, secao: "C", autex: "11.902/2026", origem: "serraria", dTopo1: 49, dTopo2: 50, dPe1: 55, dPe2: 57, comprimento: 6.0 },
  { plaqueta: 315, especie: "Jatobá", nomeCientifico: "Hymenaea courbaril", arvore: 164, secao: "A", autex: "11.902/2026", origem: "manejo", dTopo1: 58, dTopo2: 60, dPe1: 66, dPe2: 67, comprimento: 6.9 },
];

export const torasExemplo: Tora[] = base.map((t) => ({ ...t, id: String(t.plaqueta), volume: volumeTora(t) }));

export function arvoreSecao(t: Pick<Tora, "arvore" | "secao">): string {
  return t.secao ? `Árvore ${t.arvore} ${t.secao}` : `Árvore ${t.arvore}`;
}

export function somaVolume(toras: readonly Tora[]): number {
  return Math.round(toras.reduce((s, t) => s + t.volume, 0) * 10000) / 10000;
}

export function volumePorEspecie(toras: readonly Tora[]): { especie: string; volume: number; toras: number }[] {
  const mapa = new Map<string, { especie: string; volume: number; toras: number }>();
  for (const t of toras) {
    const atual = mapa.get(t.especie) ?? { especie: t.especie, volume: 0, toras: 0 };
    atual.volume = Math.round((atual.volume + t.volume) * 10000) / 10000;
    atual.toras += 1;
    mapa.set(t.especie, atual);
  }
  return [...mapa.values()].sort((a, b) => b.volume - a.volume);
}

export function porAutex(toras: readonly Tora[]): { title: string; data: Tora[] }[] {
  const mapa = new Map<string, Tora[]>();
  for (const t of toras) mapa.set(t.autex, [...(mapa.get(t.autex) ?? []), t]);
  return [...mapa.entries()].map(([title, data]) => ({ title, data }));
}
