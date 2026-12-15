/** Cálculos preliminares, não representam pagamento nem apuração oficial. */
import { estimarInssEmpregado } from "./inss-competencia";

const DIA = 86_400_000;
function dataIso(valor: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) throw new Error("Data inválida.");
  const data = new Date(`${valor}T00:00:00Z`);
  if (!Number.isFinite(data.getTime()) || data.toISOString().slice(0, 10) !== valor)
    throw new Error("Data inválida.");
  return data;
}
function dinheiro(valor: number): void {
  if (!Number.isSafeInteger(valor) || valor < 0) throw new Error("Valor monetário inválido.");
}
/** Estimativa por dias corridos no vínculo; afastamentos exigem revisão. */
export function avosDecimoTerceiro(admissao: string, referencia: string): number {
  const inicio = dataIso(admissao),
    fim = dataIso(referencia);
  if (inicio > fim) return 0;
  let avos = 0;
  for (let mes = 0; mes < 12; mes++) {
    const primeiro = new Date(Date.UTC(fim.getUTCFullYear(), mes, 1));
    const ultimo = new Date(Date.UTC(fim.getUTCFullYear(), mes + 1, 0));
    const de = Math.max(primeiro.getTime(), inicio.getTime());
    const ate = Math.min(ultimo.getTime(), fim.getTime());
    if (ate >= de && Math.floor((ate - de) / DIA) + 1 >= 15) avos++;
  }
  return avos;
}
/** Art. 130 CLT: faltas contam uma vez por dia, não por turno. */
export function diasFeriasPorFaltas(faltas: number): number {
  if (!Number.isSafeInteger(faltas) || faltas < 0) throw new Error("Número de faltas inválido.");
  if (faltas <= 5) return 30;
  if (faltas <= 14) return 24;
  if (faltas <= 23) return 18;
  if (faltas <= 32) return 12;
  return 0;
}
export function contarFaltasIntegrais(
  registros: readonly { data: string; status: string }[],
  inicio: string,
  fim: string,
): number {
  const de = dataIso(inicio),
    ate = dataIso(fim);
  if (de > ate) throw new Error("Período inválido.");
  const dias = new Set<string>();
  const justificadas = new Set<string>();
  for (const registro of registros) {
    const dia = dataIso(registro.data);
    if (dia >= de && dia <= ate && registro.status === "falta_dia_todo") dias.add(registro.data);
    if (dia >= de && dia <= ate && registro.status === "falta_justificada")
      justificadas.add(registro.data);
  }
  if ([...dias].some((dia) => justificadas.has(dia)))
    throw new Error("Presenças contraditórias no mesmo dia; confira antes do cálculo.");
  return dias.size;
}
/** Segundo pagamento isolado é apenas uma estimativa e exige conciliação do adiantamento. */
export function estimarDecimoTerceiro(
  salarioCentavos: number,
  avos: number,
  adiantamentoCentavos: number,
  competencia: string,
) {
  dinheiro(salarioCentavos);
  dinheiro(adiantamentoCentavos);
  if (!Number.isInteger(avos) || avos < 0 || avos > 12) throw new Error("Avos inválidos.");
  const brutoCentavos = Math.round((salarioCentavos * avos) / 12);
  if (!Number.isSafeInteger(brutoCentavos)) throw new Error("Valor fora do limite.");
  const inssCentavos = estimarInssEmpregado(brutoCentavos, competencia);
  const saldoCentavos =
    inssCentavos === null ? null : brutoCentavos - inssCentavos - adiantamentoCentavos;
  return {
    brutoCentavos,
    inssCentavos,
    adiantamentoCentavos,
    saldoCentavos,
    exigeConferencia: true,
  };
}

export type RegistroPresencaFerias = {
  empresaId: string;
  colaboradorId: string;
  data: string;
  status: "presente" | "meio_dia" | "falta_dia_todo" | "falta_justificada";
};

/** Soma meses ancorada à admissão, preservando o último dia quando necessário. */
function aniversarioMes(admissao: Date, meses: number): Date {
  const ano = admissao.getUTCFullYear();
  const mes = admissao.getUTCMonth() + meses;
  const ultimo = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
  return new Date(Date.UTC(ano, mes, Math.min(admissao.getUTCDate(), ultimo)));
}
function iso(data: Date): string {
  return data.toISOString().slice(0, 10);
}

/** Contagem estimada: ausências e afastamentos especiais exigem conferência. */
export function periodosAquisitivos(e: {
  empresaId: string;
  colaboradorId: string;
  admissao: string;
  referencia: string;
  presencas: readonly RegistroPresencaFerias[];
  periodosQuitados: readonly string[];
}) {
  if (!e.empresaId || !e.colaboradorId) throw new Error("Informe empresa e colaborador.");
  const admissao = dataIso(e.admissao),
    referencia = dataIso(e.referencia);
  if (referencia < admissao) throw new Error("Referência anterior à admissão.");
  const quitados = new Set(e.periodosQuitados);
  if (quitados.size !== e.periodosQuitados.length) throw new Error("Período quitado duplicado.");
  const registros = e.presencas.filter(
    (p) => p.empresaId === e.empresaId && p.colaboradorId === e.colaboradorId,
  );
  const periodos = [];
  let n = 0;
  while (aniversarioMes(admissao, n * 12) <= referencia) {
    if (n > 100) throw new Error("Período de admissão fora do limite.");
    const inicio = aniversarioMes(admissao, n * 12);
    const proximo = aniversarioMes(admissao, (n + 1) * 12);
    const fim = new Date(proximo.getTime() - DIA);
    const completo = referencia >= fim;
    const fimConsulta = referencia < fim ? referencia : fim;
    const faltas = contarFaltasIntegrais(registros, iso(inicio), iso(fimConsulta));
    let avos = 0;
    for (let mes = 0; mes < 12; mes++) {
      const inicioMes = aniversarioMes(admissao, n * 12 + mes);
      const fimMes = new Date(aniversarioMes(admissao, n * 12 + mes + 1).getTime() - DIA);
      const ate = Math.min(fimMes.getTime(), referencia.getTime());
      if (ate >= inicioMes.getTime() && (ate - inicioMes.getTime()) / DIA + 1 >= 15) avos++;
    }
    const diasRestantes = Math.max(0, Math.ceil((proximo.getTime() - referencia.getTime()) / DIA));
    periodos.push({
      inicio: iso(inicio),
      fim: iso(fim),
      completo,
      quitado: quitados.has(iso(inicio)),
      faltas,
      diasDireito: diasFeriasPorFaltas(faltas),
      avos,
      alertaAquisicao: !completo && diasRestantes <= 30,
      diasRestantes,
    });
    n++;
  }
  return periodos;
}

/** Estimativa isolada: outras verbas na competência podem alterar o INSS final. */
export function estimarFerias(e: {
  salarioCentavos: number;
  diasDireito: number;
  abono: boolean;
  competencia: string;
}) {
  dinheiro(e.salarioCentavos);
  if (!Number.isInteger(e.diasDireito) || e.diasDireito < 0 || e.diasDireito > 30)
    throw new Error("Dias de férias inválidos.");
  const diasAbono = e.abono ? Math.floor(e.diasDireito / 3) : 0;
  const diasGozo = e.diasDireito - diasAbono;
  const gozo = Math.round((e.salarioCentavos * diasGozo) / 30);
  const abono = Math.round((e.salarioCentavos * diasAbono) / 30);
  const tercoGozo = Math.round(gozo / 3);
  const tercoAbono = Math.round(abono / 3);
  const inss = estimarInssEmpregado(gozo + tercoGozo, e.competencia);
  return {
    diasGozo,
    diasAbono,
    gozo,
    abono,
    tercoGozo,
    tercoAbono,
    inss,
    liquido: inss === null ? null : gozo + abono + tercoGozo + tercoAbono - inss,
    exigeConferencia: true,
  };
}

export type MotivoAcerto =
  "sem_justa_causa" | "acordo" | "pedido_demissao" | "contrato_determinado" | "justa_causa";
/** Valores informados em centavos; FGTS estimado não substitui extrato ou histórico real. */
export function estimarAcerto(e: {
  motivo: MotivoAcerto;
  saldoSalario: number;
  decimoProporcional: number;
  feriasCompletas: number;
  feriasProporcionais: number;
  fgtsEstimado: number;
}) {
  const valores = [
    e.saldoSalario,
    e.decimoProporcional,
    e.feriasCompletas,
    e.feriasProporcionais,
    e.fgtsEstimado,
  ];
  valores.forEach(dinheiro);
  if (
    ![
      "sem_justa_causa",
      "acordo",
      "pedido_demissao",
      "contrato_determinado",
      "justa_causa",
    ].includes(e.motivo)
  )
    throw new Error("Motivo inválido.");
  const decimo = e.motivo === "justa_causa" ? 0 : e.decimoProporcional;
  const proporcional = e.motivo === "justa_causa" ? 0 : e.feriasProporcionais;
  const terco = Math.round((e.feriasCompletas + proporcional) / 3);
  const bruto = e.saldoSalario + decimo + e.feriasCompletas + proporcional + terco;
  const multa = Math.round(
    e.fgtsEstimado * (e.motivo === "sem_justa_causa" ? 0.4 : e.motivo === "acordo" ? 0.2 : 0),
  );
  if (![terco, bruto, multa].every(Number.isSafeInteger)) throw new Error("Valor fora do limite.");
  return {
    saldoSalario: e.saldoSalario,
    decimo,
    feriasCompletas: e.feriasCompletas,
    feriasProporcionais: proporcional,
    terco,
    bruto,
    fgtsEstimado: e.fgtsEstimado,
    multa,
    exigeConferencia: true,
  };
}
