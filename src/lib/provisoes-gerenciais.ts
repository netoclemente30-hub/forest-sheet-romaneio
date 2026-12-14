/** Valores gerenciais informados e conferidos pelo responsável, em centavos. */
export const AVISO_TRABALHISTA = "Os valores apresentados são estimativas gerenciais. Como envolvem valores trabalhistas, os cálculos e o recibo devem ser conferidos e validados pelo contador antes de serem usados como documento definitivo.";
export type Vinculo = "clt" | "outro" | "nao_informado";
export type Rubrica = { id: string; descricao: string; valorCentavos: number };
export type BaixaProvisao = { id: string; tipo: "decimo_terceiro" | "ferias" | "terco_ferias" | "fgts" | "outros"; valorCentavos: number };
export type ProvisaoEntrada = {
  empresaId: string; colaboradorId: string; competencia: string; vinculo: Vinculo; descricaoVinculo?: string;
  periodoInicio: string; periodoFim: string;
  mensal: Record<BaixaProvisao["tipo"], number>;
  acumuladoAnterior: Record<BaixaProvisao["tipo"], number>;
  baixas: readonly BaixaProvisao[];
};
const valido = (valor: number) => Number.isSafeInteger(valor) && valor >= 0;
function validarIdentidade(empresaId: string, colaboradorId: string, competencia: string) {
  if (!empresaId || !colaboradorId || !/^\d{4}-(0[1-9]|1[0-2])$/.test(competencia)) throw new Error("Empresa, colaborador ou competência inválida.");
}
function validarIds(ids: readonly string[]) {
  if (ids.some(id => !id) || new Set(ids).size !== ids.length) throw new Error("Registro duplicado ou sem identificação.");
}
export function calcularProvisaoConferida(e: ProvisaoEntrada) {
  validarIdentidade(e.empresaId, e.colaboradorId, e.competencia);
  if (!e.periodoInicio || !e.periodoFim || e.periodoInicio > e.periodoFim) throw new Error("Confira o período da provisão.");
  if (e.vinculo === "nao_informado" || (e.vinculo === "outro" && !e.descricaoVinculo?.trim())) throw new Error("Informe o vínculo antes de calcular.");
  const tipos = ["decimo_terceiro", "ferias", "terco_ferias", "fgts", "outros"] as const;
  validarIds(e.baixas.map(b => b.id));
  if (![...Object.values(e.mensal), ...Object.values(e.acumuladoAnterior), ...e.baixas.map(b => b.valorCentavos)].every(valido)) throw new Error("Informe valores válidos em centavos.");
  const itens = tipos.map(tipo => {
    const baixado = e.baixas.filter(b => b.tipo === tipo).reduce((s, b) => s + b.valorCentavos, 0);
    const acumulado = e.acumuladoAnterior[tipo] + e.mensal[tipo] - baixado;
    if (!Number.isSafeInteger(acumulado) || acumulado < 0) throw new Error("As baixas excedem a provisão disponível.");
    return { tipo, mensal: e.mensal[tipo], baixado, acumulado };
  });
  return { itens, aviso: AVISO_TRABALHISTA, periodoInicio: e.periodoInicio, periodoFim: e.periodoFim };
}
export type RescisaoEntrada = {
  empresaId: string; colaboradorId: string; competencia: string; vinculo: Vinculo; descricaoVinculo?: string;
  motivo: string; dataAdmissao: string; dataDesligamento: string; avisoPrevio: string;
  verbas: readonly Rubrica[]; descontos: readonly Rubrica[];
};
export function calcularRescisaoConferida(e: RescisaoEntrada) {
  validarIdentidade(e.empresaId, e.colaboradorId, e.competencia);
  if (e.vinculo === "nao_informado" || (e.vinculo === "outro" && !e.descricaoVinculo?.trim())) throw new Error("Informe o vínculo.");
  if (!e.motivo.trim() || !e.dataAdmissao || !e.dataDesligamento || e.dataDesligamento < e.dataAdmissao || !e.avisoPrevio.trim()) throw new Error("Confira motivo, datas e aviso prévio.");
  const itens = [...e.verbas, ...e.descontos];
  validarIds(itens.map(i => i.id));
  if (itens.some(i => !i.descricao.trim() || !valido(i.valorCentavos))) throw new Error("Confira as rubricas e os valores.");
  const verbas = e.verbas.reduce((s, i) => s + i.valorCentavos, 0);
  const descontos = e.descontos.reduce((s, i) => s + i.valorCentavos, 0);
  if (!Number.isSafeInteger(verbas) || !Number.isSafeInteger(descontos)) throw new Error("Total fora do limite permitido.");
  return { verbas, descontos, liquido: verbas - descontos, aviso: AVISO_TRABALHISTA };
}
