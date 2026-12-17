// Cubagem de Smalian, a mesma regra do sistema web (src/lib/volume.ts):
// diâmetro médio de cada ponta em metros; volume = média das áreas das pontas × comprimento.
export type MedidasTora = {
  dTopo1: number;
  dTopo2: number;
  dPe1: number;
  dPe2: number;
  comprimento: number;
};

function diametroMedio(d1: number, d2: number): number {
  if (!d1 || !d2) return 0;
  return (d1 + d2) / 2 / 100;
}

export function volumeTora(m: MedidasTora): number {
  const area = (d: number) => Math.PI * (d / 2) ** 2;
  const v = ((area(diametroMedio(m.dTopo1, m.dTopo2)) + area(diametroMedio(m.dPe1, m.dPe2))) / 2) * m.comprimento;
  return Math.round(v * 10000) / 10000;
}

// Hermes não traz todos os idiomas de Intl; a formatação brasileira é feita à mão.
export function fmtDecimal(v: number, casas: number): string {
  const [inteiro = "0", fracao = ""] = v.toFixed(casas).split(".");
  const milhar = inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return casas > 0 ? `${milhar},${fracao}` : milhar;
}

export const fmtM3 = (v: number) => fmtDecimal(v, 4);
