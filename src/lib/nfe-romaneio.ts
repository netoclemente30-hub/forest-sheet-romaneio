export type NotaVinculada = {
  id: string; empresa_id: string; origem: string | null; numero: string | null;
  serie: string | null; status: string; ambiente: string; mensagem: string | null;
};

/** Seleciona somente registros da empresa e do romaneio informados. */
export function notasDoRomaneio(notas: NotaVinculada[], empresa: string, id: string): NotaVinculada[] {
  return notas.filter(n => n.empresa_id === empresa && n.origem === `toras/${id}`);
}

export function autorizacaoConfirmada(nota: NotaVinculada): boolean {
  return nota.status === "authorized" && !!nota.numero && !nota.mensagem?.startsWith("ALERTA:");
}
