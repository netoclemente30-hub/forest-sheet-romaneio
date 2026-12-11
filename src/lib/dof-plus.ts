export type ItemDof = { autex: string | null; arvore: number; picada?: string | number | null; secao: string | null; plaqueta?: number; especie: string | null; nome_cientifico?: string | null; volume: number | string };
const placas = (s: string) => (s.toUpperCase().match(/[A-Z]{3}-?[0-9][A-Z0-9][0-9]{2}/g) ?? []).map(p => p.replace('-', '')).map(p => p.slice(0, 3) + '-' + p.slice(3));
export function pacoteDof(cab: { data: string; placa?: string | null; julieta?: string | null; descricao_rota?: string }, itens: ItemDof[]) {
  const autex = [...new Set(itens.map(t => t.autex?.trim()))];
  if (!itens.length || autex.length !== 1 || !autex[0]) throw new Error('Selecione toras de uma única AUTEX para copiar o pacote.');
  const d = new Date(cab.data + 'T12:00:00Z');
  if (!Number.isFinite(d.getTime())) throw new Error('Data do romaneio inválida.');
  const br = (v: Date) => v.toISOString().slice(0, 10).split('-').reverse().join('/');
  const dataEmissao = br(d); d.setUTCDate(d.getUTCDate() + 3);
  const grupos = new Map<string, { nomePopular: string; nomeCientifico: string | null; qtdToras: number; volumeTotalM3: string; toras: { arvore: number; picada: string | number | null; codigoArvore: string; secao: string; plaqueta?: number; volumeM3: string }[] }>();
  for (const t of itens) {
    if (!Number.isFinite(Number(t.volume)) || Number(t.volume) <= 0) throw new Error('Volume inválido.');
    const nomePopular = t.especie ?? ''; const nomeCientifico = t.nome_cientifico ?? null;
    const k = JSON.stringify([nomePopular, nomeCientifico]);
    const g = grupos.get(k) ?? { nomePopular, nomeCientifico, qtdToras: 0, volumeTotalM3: '0.0000', toras: [] };
    const picada = t.picada === '' ? null : t.picada ?? null;
    g.toras.push({ arvore: t.arvore, picada, codigoArvore: picada != null ? `${t.arvore}P${picada}` : `${t.arvore}`, secao: (t.secao ?? '').toUpperCase().trim(), ...(t.plaqueta != null ? { plaqueta: t.plaqueta } : {}), volumeM3: Number(t.volume).toFixed(4) });
    g.qtdToras++; g.volumeTotalM3 = (g.toras.reduce((s, v) => s + Math.round(Number(v.volumeM3) * 10000), 0) / 10000).toFixed(4); grupos.set(k, g);
  }
  return { formato: 'gestor-florestal-dof-plus-v1', autex: autex[0], dataEmissao, dataValidade: br(d), transporte: { placaCavalo: placas(cab.placa ?? '')[0] ?? '', placasReboque: placas(cab.julieta ?? ''), rota: cab.descricao_rota ?? '' }, especies: [...grupos.values()] };
}
