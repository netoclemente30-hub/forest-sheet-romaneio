import { estimarInssEmpregado } from "./inss-competencia";

export type TipoProvisao = "decimo_1" | "decimo_2" | "decimo_unico" | "ferias" | "acerto";
export type MotivoAcerto =
  "sem_justa_causa" | "pedido_demissao" | "termino_contrato" | "acordo" | "justa_causa";
export type PresencaProvisao = {
  colaborador_id: string | null;
  funcionario?: string;
  data: string;
  status: string;
};
export type ColaboradorProvisao = {
  id: string;
  nome: string;
  salario: number;
  admissao: string;
  ativo: boolean;
  vinculo: string;
};
export type PagamentoProvisao = {
  id: string;
  empresa_id: string;
  colaborador_id: string;
  tipo: TipoProvisao;
  referencia_ano_ou_periodo: string;
  valor_bruto: number;
  desconto_inss: number;
  valor_liquido: number;
  dias_ferias: number;
  abono_pecuniario: boolean;
  motivo_desligamento: string | null;
  eh_historico: boolean;
  chave_idempotencia: string;
  observacoes: string;
  pago_em: string;
  registrado_por: string;
  criado_em: string;
};
export type ParcelaCalculo = { nome: string; centavos: number };
export type CalculoProvisao = {
  bruto: number;
  inss: number | null;
  liquido: number | null;
  abatido: number;
  itens: ParcelaCalculo[];
  dias: number;
  referencia: string;
  avisos: string[];
};
const DIA = 86400000;
export const centavos = (reais: number) => Math.round(reais * 100);
export function dataCivil(texto: string): Date {
  const d = new Date(`${texto}T00:00:00Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(texto) ||
    !Number.isFinite(d.getTime()) ||
    d.toISOString().slice(0, 10) !== texto
  )
    throw new Error("Informe uma data válida.");
  return d;
}
const iso = (d: Date) => d.toISOString().slice(0, 10);
function mesesDepois(data: string, meses: number): string {
  const d = dataCivil(data),
    dia = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + meses);
  const ultimo = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(dia, ultimo));
  return iso(d);
}
const anterior = (data: string) => iso(new Date(dataCivil(data).getTime() - DIA));
export function faltasInteiras(
  presencas: PresencaProvisao[],
  id: string,
  inicio: string,
  fim: string,
): string[] {
  const dias = new Map<string, Set<string>>();
  for (const p of presencas)
    if (p.colaborador_id === id && p.data >= inicio && p.data <= fim) {
      const estados = dias.get(p.data) ?? new Set<string>();
      estados.add(p.status);
      dias.set(p.data, estados);
    }
  for (const estados of dias.values()) {
    if (estados.has("falta_dia_todo") && estados.size > 1)
      throw new Error("Presenças contraditórias no mesmo dia; confira antes de calcular.");
  }
  return [...dias]
    .filter(
      ([, s]) =>
        s.has("falta_dia_todo") &&
        !s.has("falta_justificada") &&
        !s.has("presente") &&
        !s.has("meio_dia"),
    )
    .map(([d]) => d)
    .sort();
}
export function diasDireitoFerias(faltas: number): number {
  if (!Number.isInteger(faltas) || faltas < 0) throw new Error("Faltas inválidas.");
  return faltas <= 5 ? 30 : faltas <= 14 ? 24 : faltas <= 23 ? 18 : faltas <= 32 ? 12 : 0;
}
export function avosNoAno(
  admissao: string,
  referencia: string,
  presencas: PresencaProvisao[],
  id: string,
): number {
  dataCivil(admissao);
  const ref = dataCivil(referencia),
    ano = ref.getUTCFullYear();
  let avos = 0;
  for (let m = 0; m < 12; m++) {
    const inicio = iso(new Date(Date.UTC(ano, m, 1))),
      fim = iso(new Date(Date.UTC(ano, m + 1, 0)));
    const a = inicio > admissao ? inicio : admissao,
      b = fim < referencia ? fim : referencia;
    if (a > b) continue;
    const dias =
      Math.round((dataCivil(b).getTime() - dataCivil(a).getTime()) / DIA) +
      1 -
      faltasInteiras(presencas, id, a, b).length;
    if (dias >= 15) avos++;
  }
  return avos;
}
export type PeriodoFerias = {
  inicio: string;
  fim: string;
  limite: string;
  referencia: string;
  avos: number;
  faltas: number;
  direito: number;
  pagos: number;
  saldo: number;
  adquirido: boolean;
  alerta: string;
};
export function periodosFerias(
  c: ColaboradorProvisao,
  referencia: string,
  presencas: PresencaProvisao[],
  pagamentos: PagamentoProvisao[],
): PeriodoFerias[] {
  dataCivil(referencia);
  dataCivil(c.admissao);
  if (c.admissao > referencia) return [];
  const periodos: PeriodoFerias[] = [];
  for (let n = 0; n < 120; n++) {
    const inicio = mesesDepois(c.admissao, n * 12);
    if (inicio > referencia) break;
    const aniversario = mesesDepois(c.admissao, (n + 1) * 12),
      fim = anterior(aniversario),
      limite = anterior(mesesDepois(c.admissao, (n + 2) * 12));
    const adquirido = referencia >= aniversario;
    let avos = 0;
    for (let m = 0; m < 12; m++) {
      const a = mesesDepois(c.admissao, n * 12 + m),
        b = anterior(mesesDepois(c.admissao, n * 12 + m + 1));
      if (b <= referencia) avos++;
      else if (
        a <= referencia &&
        (dataCivil(referencia).getTime() - dataCivil(a).getTime()) / DIA + 1 >= 15
      )
        avos++;
    }
    const faltas = faltasInteiras(
      presencas,
      c.id,
      inicio,
      fim < referencia ? fim : referencia,
    ).length;
    const direito = adquirido
      ? diasDireitoFerias(faltas)
      : Math.floor((diasDireitoFerias(faltas) * avos) / 12);
    const chave = `${inicio}/${fim}`;
    const pagos = pagamentos
      .filter(
        (p) =>
          p.colaborador_id === c.id && p.tipo === "ferias" && p.referencia_ano_ou_periodo === chave,
      )
      .reduce((s, p) => s + Number(p.dias_ferias), 0);
    const saldo = Math.max(0, direito - pagos),
      ate = Math.round((dataCivil(limite).getTime() - dataCivil(referencia).getTime()) / DIA);
    const alerta =
      saldo === 0
        ? "Quitado"
        : !adquirido
          ? "Proporcionais"
          : ate < 0
            ? "Férias vencidas — conferir dobra com contador"
            : ate <= 30
              ? `Prazo de concessão vence em ${ate} dias`
              : "Férias adquiridas";
    periodos.push({
      inicio,
      fim,
      limite,
      referencia: chave,
      avos,
      faltas,
      direito,
      pagos,
      saldo,
      adquirido,
      alerta,
    });
  }
  return periodos;
}
const avisosBase = [
  "Estimativa: confira com o contador antes de pagar. Sem presença registrada, consideram-se os dias do vínculo; faltas de dia inteiro são deduplicadas por data.",
];
export function calcularDecimo(
  c: ColaboradorProvisao,
  referencia: string,
  tipo: TipoProvisao,
  presencas: PresencaProvisao[],
  pagamentos: PagamentoProvisao[],
): CalculoProvisao {
  const ano = referencia.slice(0, 4),
    avos = avosNoAno(c.admissao, referencia, presencas, c.id),
    total = Math.round((centavos(c.salario) * avos) / 12);
  const anteriores = pagamentos.filter(
    (p) =>
      p.colaborador_id === c.id &&
      p.tipo.startsWith("decimo_") &&
      p.referencia_ano_ou_periodo === ano,
  );
  const pago = anteriores.reduce((s, p) => s + centavos(Number(p.valor_liquido)), 0),
    inssPago = anteriores.reduce((s, p) => s + centavos(Number(p.desconto_inss)), 0);
  const inssTotal = estimarInssEmpregado(total, referencia.slice(0, 7));
  const finalizado = anteriores.some((p) => p.tipo === "decimo_2" || p.tipo === "decimo_unico");
  const bruto = finalizado
    ? 0
    : tipo === "decimo_1"
      ? Math.max(0, Math.round(total / 2) - pago)
      : Math.max(0, total - pago - inssPago);
  const inss =
    tipo === "decimo_1" ? 0 : inssTotal === null ? null : Math.max(0, inssTotal - inssPago);
  return {
    bruto,
    inss,
    liquido: inss === null ? null : Math.max(0, bruto - inss),
    abatido: pago,
    dias: 0,
    referencia: ano,
    itens: [
      { nome: `13º integral estimado (${avos}/12 avos)`, centavos: total },
      { nome: "Parcelas anteriores (inclui histórico)", centavos: -pago },
    ],
    avisos: [
      ...avisosBase,
      ...(inssTotal === null && tipo !== "decimo_1"
        ? ["Tabela INSS indisponível para este ano. Registro de cálculo bloqueado."]
        : []),
    ],
  };
}
export function calcularFerias(
  c: ColaboradorProvisao,
  periodo: PeriodoFerias,
  referencia: string,
  dias: number,
  abono: boolean,
): CalculoProvisao {
  if (!Number.isInteger(dias) || dias < 0 || dias > periodo.saldo)
    throw new Error("Dias superiores ao saldo de férias.");
  const venda = abono ? Math.floor(dias / 3) : 0,
    gozo = dias - venda,
    salario = centavos(c.salario);
  const base = Math.round((salario * gozo) / 30),
    terco = Math.round(base / 3),
    valorAbono = Math.round((salario * venda) / 30),
    tercoAbono = Math.round(valorAbono / 3);
  const bruto = base + terco + valorAbono + tercoAbono,
    inss = estimarInssEmpregado(base + terco, referencia.slice(0, 7));
  return {
    bruto,
    inss,
    liquido: inss === null ? null : Math.max(0, bruto - inss),
    abatido: 0,
    dias,
    referencia: periodo.referencia,
    itens: [
      { nome: `Férias: ${gozo} dias de gozo`, centavos: base },
      { nome: "1/3 constitucional", centavos: terco },
      { nome: `Abono: ${venda} dias (não integra base INSS)`, centavos: valorAbono },
      { nome: "1/3 sobre abono", centavos: tercoAbono },
    ],
    avisos: [
      ...avisosBase,
      periodo.alerta,
      ...(!periodo.adquirido
        ? [
            "Férias proporcionais: estimativa para conferência; antecipação depende de validação contábil.",
          ]
        : []),
    ],
  };
}
export function calcularAcerto(
  c: ColaboradorProvisao,
  referencia: string,
  motivo: MotivoAcerto,
  presencas: PresencaProvisao[],
  pagamentos: PagamentoProvisao[],
  salarioPago = 0,
  fgtsInformado?: number,
): CalculoProvisao & { fgts: number; multa: number } {
  const ref = dataCivil(referencia),
    salario = centavos(c.salario),
    inicio = referencia.slice(0, 7) + "-01";
  const desde = c.admissao > inicio ? c.admissao : inicio;
  const dias =
    c.admissao > referencia
      ? 0
      : Math.max(
          0,
          Math.min(30, Math.round((ref.getTime() - dataCivil(desde).getTime()) / DIA) + 1) -
            faltasInteiras(presencas, c.id, desde, referencia).length,
        );
  const saldoSalario = Math.round((salario * dias) / 30),
    inssSalario = estimarInssEmpregado(saldoSalario, referencia.slice(0, 7));
  const decimo = calcularDecimo(c, referencia, "decimo_unico", presencas, pagamentos);
  const periodos = periodosFerias(c, referencia, presencas, pagamentos),
    vencidas = periodos
      .filter((p) => p.adquirido)
      .reduce((s, p) => s + Math.round((salario * p.saldo) / 30), 0);
  const proporcional =
    motivo === "justa_causa"
      ? 0
      : periodos
          .filter((p) => !p.adquirido)
          .reduce((s, p) => s + Math.round((salario * p.saldo) / 30), 0);
  const terco = Math.round((vencidas + proporcional) / 3),
    bruto =
      saldoSalario +
      (motivo === "justa_causa" ? 0 : decimo.bruto) +
      vencidas +
      proporcional +
      terco;
  const inss =
    inssSalario === null || (motivo !== "justa_causa" && decimo.inss === null)
      ? null
      : inssSalario + (motivo === "justa_causa" ? 0 : (decimo.inss ?? 0));
  const meses = Math.max(
    0,
    (ref.getUTCFullYear() - dataCivil(c.admissao).getUTCFullYear()) * 12 +
      ref.getUTCMonth() -
      dataCivil(c.admissao).getUTCMonth(),
  );
  const fgts = fgtsInformado ?? Math.round((salario * meses + saldoSalario) * 0.08),
    multa = Math.round(fgts * (motivo === "sem_justa_causa" ? 0.4 : motivo === "acordo" ? 0.2 : 0));
  const anteriorPago = pagamentos
    .filter(
      (p) =>
        p.colaborador_id === c.id &&
        p.tipo === "acerto" &&
        p.referencia_ano_ou_periodo === referencia,
    )
    .reduce((s, p) => s + centavos(Number(p.valor_liquido)), 0);
  const abatido = salarioPago + anteriorPago;
  return {
    bruto,
    inss,
    liquido: inss === null ? null : Math.max(0, bruto - inss - abatido),
    abatido,
    dias: 0,
    referencia,
    fgts,
    multa,
    itens: [
      { nome: `Saldo de salário (${dias} dias)`, centavos: saldoSalario },
      { nome: "13º proporcional restante", centavos: motivo === "justa_causa" ? 0 : decimo.bruto },
      { nome: "Férias adquiridas não pagas", centavos: vencidas },
      { nome: "Férias proporcionais", centavos: proporcional },
      { nome: "1/3 constitucional de férias", centavos: terco },
      { nome: "Salário/acerto já pago (abatimento)", centavos: -abatido },
    ],
    avisos: [
      ...avisosBase,
      "FGTS é estimativa sem extrato, histórico salarial, correção ou depósitos do 13º; multa não está incluída no líquido do recibo. Aviso-prévio, IRRF, dobra de férias e descontos de demissão exigem conferência do contador.",
    ],
  };
}
