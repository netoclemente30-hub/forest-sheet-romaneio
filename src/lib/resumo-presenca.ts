import type { PresencaLocal } from "./campo-local";

/** Resumo informativo dos apontamentos; não presume escala, feriados ou descontos. */
export function resumirPresencas(
  registros: readonly PresencaLocal[],
  empresaId: string,
  colaboradorId: string,
  competencia: string,
) {
  if (!empresaId || !colaboradorId || !/^\d{4}-(0[1-9]|1[0-2])$/.test(competencia))
    throw new Error("Informe empresa, colaborador e competência válidos.");
  const dias = new Map<string, PresencaLocal[]>();
  for (const p of registros) {
    if (
      p.empresaId !== empresaId ||
      p.colaboradorId !== colaboradorId ||
      !p.data.startsWith(`${competencia}-`)
    )
      continue;
    const data = new Date(`${p.data}T12:00:00Z`);
    if (!Number.isFinite(data.getTime()) || data.toISOString().slice(0, 10) !== p.data)
      throw new Error("Data de presença inválida.");
    dias.set(p.data, [...(dias.get(p.data) ?? []), p]);
  }
  let diasTrabalhados = 0;
  let meiosPeriodos = 0;
  let faltas = 0;
  let justificadas = 0;
  let periodosSemApontamento = 0;
  let pendentes = 0;
  const inconsistencias: string[] = [];
  for (const [data, itens] of dias) {
    pendentes += itens.filter((p) => !p.sincronizadaEm).length;
    const turnos = new Set(itens.map((p) => p.turno));
    if (
      turnos.size !== itens.length ||
      itens.some(
        (p) =>
          !["08h", "14h"].includes(p.turno) ||
          !["presente", "meio_dia", "falta_dia_todo", "falta_justificada"].includes(p.status),
      )
    ) {
      inconsistencias.push(data);
      continue;
    }
    periodosSemApontamento += 2 - turnos.size;
    const estados = new Set(itens.map((p) => p.status));
    // Os estados legados meio_dia e falta_dia_todo representam um dia,
    // e não podem ser combinados com um estado diferente sem esclarecimento.
    if ((estados.has("meio_dia") || estados.has("falta_dia_todo")) && estados.size > 1) {
      inconsistencias.push(data);
      continue;
    }
    if (estados.has("meio_dia")) {
      meiosPeriodos += 1;
      continue;
    }
    if (estados.has("falta_dia_todo")) {
      faltas += 1;
      continue;
    }
    const presentes = itens.filter((p) => p.status === "presente").length;
    if (presentes === 2) diasTrabalhados += 1;
    else if (presentes === 1) meiosPeriodos += 1;
    if (estados.has("falta_justificada")) justificadas += 1;
  }
  return {
    diasTrabalhados,
    meiosPeriodos,
    faltas,
    justificadas,
    periodosSemApontamento,
    pendentes,
    inconsistencias: inconsistencias.sort(),
  };
}
