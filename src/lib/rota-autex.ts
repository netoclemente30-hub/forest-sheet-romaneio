export type AutexComRota = { empresa_id: string; numero: string; rota_padrao?: string | null };

/** Never choose an arbitrary route when a load contains multiple AUTEXs. */
export function rotaDaCarga(autex: readonly AutexComRota[], empresa: string | null | undefined, itens: readonly { autex: string | null }[]): string {
  if (!empresa || !itens.length) return '';
  const numeros = new Set(itens.map(t => t.autex));
  if (numeros.size !== 1) return '';
  return autex.find(a => a.empresa_id === empresa && a.numero === itens[0]?.autex)?.rota_padrao ?? '';
}
