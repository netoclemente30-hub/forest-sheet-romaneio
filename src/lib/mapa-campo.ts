import type { Arvore } from "./data";
import type { ArrastoArvore } from "./arrasto-arvore";
import type { Coordenada } from "./exploracao";
import { coordenadaValida, distanciaMetros, validarAbateProximo } from "./exploracao";
import { validarArrastoArvore } from "./arrasto-arvore";
import { categoriaExploravel } from './arvores-exploraveis';

export const GRUPOS_MAPA = {
  exploraveis: { label: 'Exploráveis (em pé)', cor: '#16a34a' },
  abatidas: { label: 'Abatidas / Exploradas', cor: '#2563eb' },
  substitutas: { label: 'Substitutas', cor: '#eab308' },
  porta_semente: { label: 'Porta-semente', cor: '#dc2626' },
  outras: { label: 'Remanescentes / Outras', cor: '#9333ea' },
} as const;
export type GrupoMapa = keyof typeof GRUPOS_MAPA;
export type FiltroMapa = 'geral' | GrupoMapa;
type SituacaoArvore = Pick<Arvore, 'categoria' | 'abatida_em' | 'nao_abatida_motivo'> & {
  explorada?: boolean; encerrada?: boolean; status?: string | null;
};
const normalizarMapa = (s: string | null | undefined) => (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/[-_\s]+/g, ' ');

/** Physical evidence wins over category; a recorded refusal never appears standing/exploitable. */
export function classificarArvoreMapa(a: SituacaoArvore, possuiToras = false, manejoEncerrado = false): GrupoMapa {
  if (possuiToras || a.abatida_em || a.explorada || ['abatida', 'explorada'].includes(normalizarMapa(a.status))) return 'abatidas';
  if (a.nao_abatida_motivo?.trim()) return 'outras';
  const categoria = normalizarMapa(a.categoria);
  if (categoria === 'substituta') return 'substitutas';
  if (categoria === 'porta semente') return 'porta_semente';
  if (categoriaExploravel(a.categoria) && !manejoEncerrado && !a.encerrada && normalizarMapa(a.status) !== 'encerrada') return 'exploraveis';
  return 'outras';
}

export type ArvoreClassificadaMapa = { arvore: Arvore; grupo: GrupoMapa; plaquetas: number[] };
type ToraMapa = { empresa_id: string | null; autex: string | null; arvore: number | null; plaqueta: number };
export function classificarInventarioMapa(arvores: readonly Arvore[], toras: readonly ToraMapa[], empresa: string | null, autex: string, encerrado = false): ArvoreClassificadaMapa[] {
  if (!empresa) return [];
  const porArvore = new Map<number, number[]>();
  for (const t of toras) {
    if (t.empresa_id !== empresa || t.autex !== autex || t.arvore == null) continue;
    const plaquetas = porArvore.get(t.arvore) ?? [];
    plaquetas.push(t.plaqueta); porArvore.set(t.arvore, plaquetas);
  }
  return arvores.filter(a => a.empresa_id === empresa && a.autex === autex).map(arvore => {
    const plaquetas = porArvore.get(arvore.numero) ?? [];
    return { arvore, grupo: classificarArvoreMapa(arvore, plaquetas.length > 0, encerrado), plaquetas };
  });
}

/** Lê números isolados e intervalos inclusivos digitados no filtro do mapa. */
export function numerosDoFiltroArvores(texto: string): number[] {
  const partes = texto.trim().split(/[;,\s]+/).filter(Boolean);
  if (!partes.length) return [];
  const numeros = new Set<number>();
  for (const parte of partes) {
    const intervalo = /^(\d+)-(\d+)$/.exec(parte);
    if (intervalo) {
      const inicio = Number(intervalo[1]), fim = Number(intervalo[2]);
      if (!Number.isSafeInteger(inicio) || !Number.isSafeInteger(fim) || inicio < 1 || fim < inicio || fim - inicio > 10000) continue;
      for (let n = inicio; n <= fim; n++) numeros.add(n);
      continue;
    }
    if (/^\d+$/.test(parte)) {
      const n = Number(parte);
      if (Number.isSafeInteger(n) && n > 0) numeros.add(n);
    }
  }
  return [...numeros].sort((a, b) => a - b);
}

export function filtrarArvoresMapa(itens: readonly ArvoreClassificadaMapa[], filtro: FiltroMapa, busca: string) {
  const termo = normalizarMapa(busca);
  const numeros = numerosDoFiltroArvores(busca);
  const expressaoNumerica = !!numeros.length && /^[\d\s,;-]+$/.test(busca.trim());
  const encontradas = itens.filter(({ arvore, plaquetas }) => !termo || (expressaoNumerica
    ? numeros.includes(arvore.numero) || plaquetas.some((p) => numeros.includes(p))
    : /^\d+$/.test(termo)
      ? arvore.numero === Number(termo) || plaquetas.includes(Number(termo))
      : normalizarMapa(arvore.nome_vulgar).includes(termo)));
  return {
    visiveis: encontradas.filter(t => filtro === 'geral' || t.grupo === filtro),
    ocultas: termo ? encontradas.filter(t => filtro !== 'geral' && t.grupo !== filtro) : [],
  };
}

export function contarGruposMapa(itens: readonly ArvoreClassificadaMapa[]): Record<FiltroMapa, number> {
  const contagens = { geral: itens.length, exploraveis: 0, abatidas: 0, substitutas: 0, porta_semente: 0, outras: 0 };
  for (const t of itens) contagens[t.grupo]++;
  return contagens;
}

export const LARGURA_MAPA = 640;
export const ALTURA_MAPA = 420;
export const ZOOM_MIN = 1;
export const ZOOM_MAX = 12;

export function limitarZoom(valor: number): number {
  if (!Number.isFinite(valor)) return ZOOM_MIN;
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, valor));
}

/** Mantém os limites do mapa visíveis mesmo ao arrastar/zoom. */
export function centroMapa(x: number, y: number, zoom: number) {
  const z = limitarZoom(zoom);
  const meioX = LARGURA_MAPA / (2 * z);
  const meioY = ALTURA_MAPA / (2 * z);
  const normalizar = (v: number, base: number) => Number.isFinite(v) ? v : base;
  return {
    x: Math.max(meioX, Math.min(LARGURA_MAPA - meioX, normalizar(x, LARGURA_MAPA / 2))),
    y: Math.max(meioY, Math.min(ALTURA_MAPA - meioY, normalizar(y, ALTURA_MAPA / 2))),
  };
}

export function janelaMapa(x: number, y: number, zoom: number) {
  const z = limitarZoom(zoom);
  const centro = centroMapa(x, y, z);
  const w = LARGURA_MAPA / z, h = ALTURA_MAPA / z;
  return [centro.x - w / 2, centro.y - h / 2, w, h] as const;
}

export type AcaoCampo = "abater" | "arrastar";
export type ArvorePerto = { arvore: Arvore; distancia: number; acao: AcaoCampo };

/** Sugestão visual, nunca execução automática. As operações refazem a validação no clique. */
export function acoesProximasMapa(
  arvores: Arvore[],
  gps: Coordenada | null,
  podeAbater: boolean,
  podeArrastar: boolean,
  arrastos: Pick<ArrastoArvore, "empresa_id" | "autex" | "arvore">[],
  empresa: string | null,
  agora = Date.now(),
): ArvorePerto[] {
  if (!empresa || !gps || !coordenadaValida(gps.lat, gps.lng)) return [];
  const resultado: ArvorePerto[] = [];
  for (const arvore of arvores) {
    if (arvore.empresa_id !== empresa ||
        arvore.latitude == null || arvore.longitude == null ||
        !coordenadaValida(Number(arvore.latitude), Number(arvore.longitude))) continue;
    const distancia = distanciaMetros(gps, {
      lat: Number(arvore.latitude), lng: Number(arvore.longitude),
    });
    if (distancia > 100) continue;

    if (podeAbater && !arvore.abatida_em && !arvore.nao_abatida_motivo &&
        !validarAbateProximo(arvore, gps, agora))
      resultado.push({ arvore, distancia, acao: "abater" });

    if (podeArrastar && !arrastos.some((a) =>
      a.empresa_id === empresa && a.autex === arvore.autex && a.arvore === arvore.numero
    ) && !validarArrastoArvore(arvore, gps, agora))
      resultado.push({ arvore, distancia, acao: "arrastar" });
  }
  return resultado.sort((a, b) => a.distancia - b.distancia || a.arvore.numero - b.arvore.numero);
}
