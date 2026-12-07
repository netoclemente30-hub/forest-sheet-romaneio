import { categoriaExploravel } from "./arvores-exploraveis";

export const categoriaBase = (categoria: string | null | undefined) => categoria?.trim() || "Não informada";
export type ItemBaseFiltro = { nome_vulgar: string; categoria: string | null; volume: number | null };
export function filtrarBase<T extends ItemBaseFiltro>(itens: readonly T[], especies: readonly string[], categorias: readonly string[]): T[] {
  return itens.filter(a => (!especies.length || especies.includes(a.nome_vulgar)) && (!categorias.length || categorias.includes(categoriaBase(a.categoria))));
}
export function resumoBase<T extends ItemBaseFiltro>(itens: readonly T[]) {
  const exploraveis = itens.filter(a => categoriaExploravel(a.categoria));
  return { quantidade: exploraveis.length, censo: itens.length, volume: exploraveis.reduce((n, a) => n + (Number(a.volume) || 0), 0) };
}
