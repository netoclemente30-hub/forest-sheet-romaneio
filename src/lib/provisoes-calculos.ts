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
  for (const registro of registros) {
    const dia = dataIso(registro.data);
    if (dia >= de && dia <= ate && registro.status === "falta_dia_todo") dias.add(registro.data);
  }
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
