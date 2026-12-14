import type { IdentidadeFechamento, PresencaFechamento } from "./fechamento-gerencial";

export type RegraFaltas = {
  identidade: IdentidadeFechamento;
  valorDiaCentavos: number;
  presencas: readonly PresencaFechamento[];
};
const valido = (n: number) => Number.isSafeInteger(n) && n >= 0;
function dataValida(d: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const data = new Date(`${d}T12:00:00Z`);
  return Number.isFinite(data.getTime()) && data.toISOString().slice(0, 10) === d;
}
/** Estimativa gerencial; nenhuma regra de DSR é inferida sem conferência. */
export function calcularFaltasGerenciais(e: RegraFaltas) {
  if (
    !e.identidade.empresaId ||
    !e.identidade.colaboradorId ||
    !/^\d{4}-(0[1-9]|1[0-2])$/.test(e.identidade.competencia) ||
    !valido(e.valorDiaCentavos)
  )
    throw new Error("Identidade, competência ou valor diário inválido.");
  const dias = new Map<string, { unidades: number; justificada: boolean; pendente: boolean }>();
  for (const p of e.presencas) {
    if (
      p.empresaId !== e.identidade.empresaId ||
      p.colaboradorId !== e.identidade.colaboradorId ||
      p.competencia !== e.identidade.competencia
    )
      continue;
    if (!dataValida(p.data) || !p.data.startsWith(e.identidade.competencia + "-"))
      throw new Error("Data de presença incompatível com a competência.");
    const dia = dias.get(p.data) ?? { unidades: 0, justificada: false, pendente: false };
    dia.unidades = Math.max(
      dia.unidades,
      p.status === "falta_dia_todo" ? 2 : p.status === "meio_dia" ? 1 : 0,
    );
    dia.justificada ||= p.status === "falta_justificada";
    dia.pendente ||= !p.sincronizada;
    dias.set(p.data, dia);
  }
  if ([...dias.values()].some((d) => d.justificada && d.unidades))
    throw new Error("Presenças contraditórias no mesmo dia; confira antes do cálculo.");
  const faltas = [...dias.entries()].filter(([, d]) => d.unidades > 0);
  const meiosDias = faltas.reduce((n, [, d]) => n + d.unidades, 0);
  const descontoFaltasCentavos = Math.round((e.valorDiaCentavos * meiosDias) / 2);
  if (!valido(descontoFaltasCentavos)) throw new Error("Valor fora do limite permitido.");
  return {
    meiosDias,
    descontoFaltasCentavos,
    descontoDsrCentavos: null,
    pendentesSincronizacao: [...dias.values()].filter((d) => d.pendente).length,
    dsrExigeConferencia: true,
  };
}
