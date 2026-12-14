export type FechamentoExistente = {
  id: string;
  empresa_id: string;
  data: string;
  detalhes: { tipo_registro?: string; colaborador_id?: string } | null;
};
/** A verificação no servidor também é necessária para operações concorrentes. */
export function fechamentoDuplicado(
  registros: readonly FechamentoExistente[],
  empresa: string,
  colaborador: string,
  competencia: string,
  idAtual?: string | null,
): boolean {
  if (!empresa || !colaborador || !/^\d{4}-(0[1-9]|1[0-2])$/.test(competencia))
    throw new Error("Empresa, colaborador ou competência inválidos.");
  return registros.some(
    (r) =>
      r.id !== idAtual &&
      r.empresa_id === empresa &&
      r.detalhes?.tipo_registro === "folha" &&
      r.detalhes.colaborador_id === colaborador &&
      r.data.slice(0, 7) === competencia,
  );
}
