/** Cálculo gerencial. Não substitui conferência contábil ou folha oficial. */
export type IdentidadeFechamento = { empresaId: string; colaboradorId: string; competencia: string };
export type PagamentoParcial = IdentidadeFechamento & {
  id: string; valorCentavos: number; status: "pendente" | "pago";
  dataPrevista: string; dataEfetiva: string | null; forma: string; observacao: string;
};
export type PresencaFechamento = IdentidadeFechamento & {
  id: string; data: string; turno: "08h" | "14h";
  status: "presente" | "meio_dia" | "falta_dia_todo" | "falta_justificada";
  sincronizada: boolean;
};
export type DescontoConferido = { descricao: string; valorCentavos: number };
export type FechamentoEntrada = IdentidadeFechamento & {
  salarioCentavos: number; adicionaisCentavos: number;
  descontos: readonly DescontoConferido[];
  pagamentos: readonly PagamentoParcial[];
  presencas: readonly PresencaFechamento[];
};
const inteiroNaoNegativo = (valor: number) => Number.isSafeInteger(valor) && valor >= 0;
const pertence = (item: IdentidadeFechamento, filtro: IdentidadeFechamento) =>
  item.empresaId === filtro.empresaId && item.colaboradorId === filtro.colaboradorId && item.competencia === filtro.competencia;

export function calcularFechamento(entrada: FechamentoEntrada) {
  if (!entrada.empresaId || !entrada.colaboradorId || !/^\d{4}-(0[1-9]|1[0-2])$/.test(entrada.competencia))
    throw new Error("Informe empresa, colaborador e competência válidos.");
  if (![entrada.salarioCentavos, entrada.adicionaisCentavos, ...entrada.descontos.map(d => d.valorCentavos)].every(inteiroNaoNegativo))
    throw new Error("Informe valores monetários válidos em centavos.");
  const ids = new Set<string>();
  let pagoCentavos = 0;
  for (const pagamento of entrada.pagamentos.filter(p => pertence(p, entrada))) {
    if (!pagamento.id || ids.has(pagamento.id)) throw new Error("Pagamento duplicado na competência.");
    ids.add(pagamento.id);
    if (!inteiroNaoNegativo(pagamento.valorCentavos)) throw new Error("Valor de pagamento inválido.");
    if (pagamento.status === "pago") {
      if (!pagamento.dataEfetiva) throw new Error("Informe a data efetiva do pagamento.");
      pagoCentavos += pagamento.valorCentavos;
    }
  }
  const presencas = entrada.presencas.filter(p => pertence(p, entrada) && p.data.startsWith(entrada.competencia + "-"));
  const descontosCentavos = entrada.descontos.reduce((s, d) => s + d.valorCentavos, 0);
  const liquidoCentavos = entrada.salarioCentavos + entrada.adicionaisCentavos - descontosCentavos;
  if (!Number.isSafeInteger(liquidoCentavos) || !Number.isSafeInteger(pagoCentavos)) throw new Error("Total fora do limite permitido.");
  return {
    liquidoCentavos, descontosCentavos, pagoCentavos, saldoCentavos: liquidoCentavos - pagoCentavos,
    presencas, pendentesSincronizacao: presencas.filter(p => !p.sincronizada).length,
    // A presença é apenas exibida; descontos precisam ser informados e conferidos.
    aviso: "Cálculo gerencial; descontos e encargos exigem conferência.",
  };
}
