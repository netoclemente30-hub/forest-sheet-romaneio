import type { Tora } from "./data";
import type { PacoteSerrado } from "./madeira-serrada";

export type ToraOrigem = Pick<
  Tora,
  | "publico_id"
  | "empresa_id"
  | "plaqueta"
  | "arvore"
  | "secao"
  | "autex"
  | "especie"
  | "serrada_em"
  | "volume"
>;
export type Disponibilidade = "todas" | "livres" | "vinculadas";
export type FiltroOrigem = {
  busca?: string;
  especie?: string;
  autex?: string;
  disponibilidade?: Disponibilidade;
};
export type CandidataOrigem = ToraOrigem & { publico_id: string; serrada_em: string; usos: number };

const norm = (v: string | null | undefined) => (v ?? "").trim().toLocaleLowerCase("pt-BR");
const instante = (v: string) => {
  const n = Date.parse(v);
  return Number.isFinite(n) ? n : 0;
};

/** How many OTHER packages already cite each log (links are many-to-many, so this never blocks). */
export function usosDasToras(
  pacotes: readonly Pick<PacoteSerrado, "id" | "empresa_id" | "toras_origem">[],
  empresa: string,
  pacoteAtual?: string,
) {
  const usos = new Map<string, number>();
  for (const p of pacotes) {
    if (p.empresa_id !== empresa || p.id === pacoteAtual) continue;
    for (const id of new Set(p.toras_origem ?? [])) usos.set(id, (usos.get(id) ?? 0) + 1);
  }
  return usos;
}

/** Only this company's already-sawn, synced logs; oldest sawing first, label number breaks ties. */
export function candidatasOrigem(
  toras: readonly ToraOrigem[],
  empresa: string,
  usos: ReadonlyMap<string, number>,
  filtro: FiltroOrigem = {},
): CandidataOrigem[] {
  const busca = norm(filtro.busca),
    especie = norm(filtro.especie),
    autex = norm(filtro.autex);
  return toras
    .filter(
      (t): t is ToraOrigem & { publico_id: string; serrada_em: string } =>
        t.empresa_id === empresa && !!t.publico_id && !!t.serrada_em,
    )
    .map((t) => ({ ...t, usos: usos.get(t.publico_id) ?? 0 }))
    .filter(
      (t) =>
        (!especie || norm(t.especie) === especie) &&
        (!autex || norm(t.autex) === autex) &&
        (filtro.disponibilidade === "livres"
          ? t.usos === 0
          : filtro.disponibilidade === "vinculadas"
            ? t.usos > 0
            : true) &&
        (!busca ||
          norm(
            `plaqueta ${t.plaqueta} árvore ${t.arvore}${t.secao ? `-${t.secao}` : ""} ${t.especie ?? ""} ${t.autex ?? ""}`,
          ).includes(busca)),
    )
    .sort((a, b) => instante(a.serrada_em) - instante(b.serrada_em) || a.plaqueta - b.plaqueta);
}

/** Suggestion only (never applied automatically): free logs of the package's species, and AUTEX when informed. */
export function sugerirOrigens(
  candidatas: readonly CandidataOrigem[],
  especies: readonly string[],
  autex: string,
): string[] {
  const alvo = new Set(especies.map(norm).filter(Boolean));
  if (!alvo.size) return [];
  const a = norm(autex);
  return candidatas
    .filter((t) => t.usos === 0 && alvo.has(norm(t.especie)) && (!a || norm(t.autex) === a))
    .map((t) => t.publico_id);
}

/** Reference totals: each linked log counts once and never adds to the package's board volume. */
export function resumoOrigens(
  toras: readonly ToraOrigem[],
  empresa: string,
  ids: readonly string[],
) {
  const unicos = new Set(ids);
  const vinculadas = toras.filter(
    (t) => t.empresa_id === empresa && !!t.publico_id && unicos.has(t.publico_id),
  );
  return {
    quantidade: unicos.size,
    encontradas: vinculadas.length,
    volume: Math.round(vinculadas.reduce((v, t) => v + Number(t.volume), 0) * 10000) / 10000,
  };
}
