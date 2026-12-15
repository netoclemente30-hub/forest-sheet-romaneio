import type { IdentidadeFechamento, PresencaFechamento } from "./fechamento-gerencial";

export type RegraFaltas = {
  identidade: IdentidadeFechamento;
  valorDiaCentavos: number;
  presencas: readonly PresencaFechamento[];
  dsr?: { habilitado: boolean; incluirMeioDia?: boolean };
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
    if (p.empresaId !== e.identidade.empresaId || p.colaboradorId !== e.identidade.colaboradorId)
      continue;
    if (!dataValida(p.data) || !p.data.startsWith(p.competencia + "-"))
      throw new Error("Data de presença incompatível com a competência.");
    const inicio = new Date(`${e.identidade.competencia}-01T12:00:00Z`);
    inicio.setUTCDate(inicio.getUTCDate() - 6);
    if (p.data < inicio.toISOString().slice(0, 10) || p.data.slice(0, 7) > e.identidade.competencia)
      continue;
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
  const faltas = [...dias.entries()].filter(
    ([data, d]) => data.startsWith(e.identidade.competencia + "-") && d.unidades > 0,
  );
  const domingos = new Set<string>();
  if (e.dsr?.habilitado) {
    for (const [data, dia] of dias) {
      if (dia.unidades !== 2 && !(e.dsr.incluirMeioDia && dia.unidades === 1)) continue;
      const domingo = new Date(`${data}T12:00:00Z`);
      domingo.setUTCDate(domingo.getUTCDate() + ((7 - domingo.getUTCDay()) % 7));
      const chave = domingo.toISOString().slice(0, 10);
      if (chave.startsWith(e.identidade.competencia + "-")) domingos.add(chave);
    }
  }
  const descontoDsrCentavos = e.dsr ? domingos.size * e.valorDiaCentavos : null;
  const meiosDias = faltas.reduce((n, [, d]) => n + d.unidades, 0);
  const descontoFaltasCentavos = Math.round((e.valorDiaCentavos * meiosDias) / 2);
  if (!valido(descontoFaltasCentavos)) throw new Error("Valor fora do limite permitido.");
  return {
    meiosDias,
    diasInteiros: faltas.filter(([, d]) => d.unidades === 2).length,
    meiosDiasSomente: faltas.filter(([, d]) => d.unidades === 1).length,
    justificadas: [...dias.entries()].filter(
      ([data, d]) => data.startsWith(e.identidade.competencia + "-") && d.justificada,
    ).length,
    descontoFaltasCentavos,
    descontoDsrCentavos,
    domingosDsr: [...domingos].sort(),
    pendentesSincronizacao: [...dias.values()].filter((d) => d.pendente).length,
    dsrExigeConferencia: true,
  };
}
