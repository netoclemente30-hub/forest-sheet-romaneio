// Cubagem de Smalian, igual à planilha Calculos_Inventario:
// D médio (m) = média dos dois diâmetros (cm) / 100; volume = média das áreas das pontas × comprimento.
export function diametroMedio(d1?: number | null, d2?: number | null): number {
  if (!d1 || !d2) return 0;
  return (d1 + d2) / 2 / 100;
}

export function volumeTora(t: {
  d_topo1?: number | null;
  d_topo2?: number | null;
  d_pe1?: number | null;
  d_pe2?: number | null;
  comprimento?: number | null;
}): number {
  const dt = diametroMedio(t.d_topo1, t.d_topo2);
  const dp = diametroMedio(t.d_pe1, t.d_pe2);
  const area = (d: number) => Math.PI * (d / 2) ** 2;
  const v = ((area(dt) + area(dp)) / 2) * (t.comprimento ?? 0);
  return Math.round(v * 10000) / 10000;
}

export type CubagemTora = Parameters<typeof volumeTora>[0] & { volume?: number | string | null; plaqueta?: number };

/** Imported saldo without dimensions retains its original volume. */
export function medidasCompletas(t: Parameters<typeof volumeTora>[0]): boolean {
  return [t.d_topo1, t.d_topo2, t.d_pe1, t.d_pe2, t.comprimento]
    .every(n => typeof n === "number" && Number.isFinite(n) && n > 0);
}

export function erroCubagem(toras: readonly CubagemTora[]): string | null {
  const t = toras.find(t => medidasCompletas(t) &&
    (!Number.isFinite(Number(t.volume)) || Math.abs(Number(t.volume) - volumeTora(t)) > 0.00005));
  return t ? `Cubagem divergente${t.plaqueta ? ` na plaqueta ${t.plaqueta}` : ""}: registrado ${fmtM3(Number(t.volume))} m³; pelas quatro medidas ${fmtM3(volumeTora(t))} m³. Confira e salve a tora antes de continuar.` : null;
}

export function exigirCubagem(toras: readonly CubagemTora[]): void {
  const erro = erroCubagem(toras);
  if (erro) throw new Error(erro);
}

/** New/explicitly edited intent only; never rewrite uncertain replay. */
export function comVolumeMedido<T extends Record<string, unknown>>(dados: T): T {
  const numero = (k: string) => {
    const v = dados[k];
    return typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v.replace(",", ".")) : null;
  };
  const m = { d_topo1: numero("d_topo1"), d_topo2: numero("d_topo2"), d_pe1: numero("d_pe1"), d_pe2: numero("d_pe2"), comprimento: numero("comprimento") };
  return medidasCompletas(m) ? { ...dados, ...m, volume: volumeTora(m) } : dados;
}

export const fmtM3 = (v: number) =>
  v.toLocaleString("pt-BR", { minimumFractionDigits: 4, maximumFractionDigits: 4 });

/** Sinal e número num único texto: um "+" condicional separado vira nó de texto
 * que o tradutor do navegador substitui, e o React quebra ao inseri-lo/removê-lo. */
export const fmtM3Sinal = (v: number, zeroPositivo = true) => `${v > 0 || (zeroPositivo && v === 0) ? "+" : ""}${fmtM3(v)}`;
