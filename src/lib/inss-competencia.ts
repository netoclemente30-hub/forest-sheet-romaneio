/** Estimativa para empregado CLT; exige tabela conhecida da competência. */
export function estimarInssEmpregado(baseCentavos: number, competencia: string): number | null {
  if (!Number.isSafeInteger(baseCentavos) || baseCentavos < 0) throw new Error("Base previdenciária inválida.");
  // Portaria Interministerial MPS/MF nº 13, de 09/01/2026. Não extrapolar para outros anos.
  if (!/^2026-(0[1-9]|1[0-2])$/.test(competencia)) return null;
  const faixas = [{ limite: 162100, taxa: 750 }, { limite: 290284, taxa: 900 },
    { limite: 435427, taxa: 1200 }, { limite: 847555, taxa: 1400 }];
  let anterior = 0n, acumulado = 0n;
  const base = BigInt(baseCentavos);
  for (const faixa of faixas) {
    const limite = BigInt(faixa.limite);
    const faixaBase = (base < limite ? base : limite) - anterior;
    if (faixaBase > 0n) acumulado += faixaBase * BigInt(faixa.taxa);
    anterior = limite;
    if (base <= limite) break;
  }
  return Number((acumulado + 5000n) / 10000n);
}
