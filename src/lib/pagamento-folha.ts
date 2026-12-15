export type TipoPagamentoFolha = "quinzena" | "adiantamento" | "parcial" | "quitacao";
export type PagamentoNovo = {
  operacao_id: string;
  fechamento_id: string;
  colaborador_id: string;
  competencia: string;
  tipo: TipoPagamentoFolha;
  valor_centavos: number;
  data_pagamento: string;
  forma: string;
  observacao: string;
};
export type PagamentoConfirmado = Omit<PagamentoNovo, "valor_centavos"> & {
  empresa_id: string;
  valor: number;
  criado_em: string;
};
export function resumoPagamentos(
  liquidoCentavos: number,
  pagamentos: readonly PagamentoConfirmado[],
) {
  if (!Number.isSafeInteger(liquidoCentavos) || liquidoCentavos < 0)
    throw new Error("Líquido inválido.");
  const ids = new Set<string>();
  let pagoCentavos = 0;
  for (const p of pagamentos) {
    if (!p.operacao_id || ids.has(p.operacao_id))
      throw new Error("Pagamento duplicado no histórico.");
    ids.add(p.operacao_id);
    const centavos = Math.round(Number(p.valor) * 100);
    if (!Number.isSafeInteger(centavos) || centavos <= 0)
      throw new Error("Valor de pagamento inválido.");
    pagoCentavos += centavos;
  }
  if (!Number.isSafeInteger(pagoCentavos) || pagoCentavos > liquidoCentavos)
    throw new Error("Pagamentos superam o líquido; confira o histórico.");
  const saldoCentavos = liquidoCentavos - pagoCentavos;
  return {
    pagoCentavos,
    saldoCentavos,
    status: saldoCentavos === 0 ? "quitado" : pagoCentavos ? "parcial" : "aberto",
  } as const;
}
