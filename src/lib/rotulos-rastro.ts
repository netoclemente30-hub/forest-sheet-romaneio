import type { PontoRastro } from "./exploracao";

export type RastroRotulado = { id: string; nome: string; pontos: PontoRastro[] };

/** Gera números estáveis em ordem cronológica para os rastros de uma AUTEX. */
export function rotularRastros(pontos: readonly PontoRastro[]): RastroRotulado[] {
  const grupos = new Map<string, PontoRastro[]>();
  for (const ponto of pontos) {
    const id = ponto.sessao_id ?? "antigo";
    grupos.set(id, [...(grupos.get(id) ?? []), ponto]);
  }
  return [...grupos].map(([id, itens]) => ({
    id,
    pontos: itens.sort((a, b) => a.capturado_em.localeCompare(b.capturado_em) || a.id.localeCompare(b.id)),
    primeiro: itens.reduce((menor, ponto) => ponto.capturado_em < menor ? ponto.capturado_em : menor, itens[0]?.capturado_em ?? ""),
  })).sort((a, b) => a.primeiro.localeCompare(b.primeiro) || a.id.localeCompare(b.id))
    .map(({ id, pontos }, indice) => ({ id, nome: `Rastro ${indice + 1}`, pontos }));
}
