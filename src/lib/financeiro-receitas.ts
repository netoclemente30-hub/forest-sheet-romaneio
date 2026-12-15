import { z } from "zod";

export const limiteCentavos = 9_000_000_000_000;
const dinheiro = z.number().int().min(1).max(limiteCentavos);
const dataCivil = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => {
    const d = new Date(s + "T00:00:00Z");
    return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }, "Data inválida");
export const vendaSchema = z
  .object({
    cliente_nome: z.string().trim().min(1).max(200),
    cliente_documento: z.string().trim().max(40),
    carga: z.string().trim().min(1).max(200),
    data: dataCivil,
    valor_centavos: dinheiro,
    inicial_centavos: z.number().int().min(0).max(limiteCentavos),
  })
  .refine((d) => d.inicial_centavos <= d.valor_centavos, "Recebimento acima do saldo");
export const receberSchema = z.object({
  receita_id: z.string().uuid(),
  data: dataCivil,
  valor_centavos: dinheiro,
  historico: z.string().trim().min(1).max(1000),
  quitar: z.boolean(),
});
export const encargoSchema = z.object({
  competencia: dataCivil.refine((s) => s.endsWith("-01"), "Informe a competência"),
  tipo: z.enum(["INSS", "FGTS", "Impostos", "Outros"]),
  descricao: z.string().trim().min(1).max(1000),
  valor_centavos: dinheiro,
  vencimento: dataCivil,
  pago_em: z.union([dataCivil, z.literal("")]),
});
export const pagarEncargoSchema = z.object({ encargo_id: z.string().uuid(), pago_em: dataCivil });
export const editarVendaSchema = z.object({
  receita_id: z.string().uuid(),
  cliente_nome: z.string().trim().min(1).max(200),
  cliente_documento: z.string().trim().max(40),
  carga: z.string().trim().min(1).max(200),
  data: dataCivil,
  valor_centavos: dinheiro,
});
export const editarEncargoSchema = z.object({
  encargo_id: z.string().uuid(),
  competencia: dataCivil.refine((s) => s.endsWith("-01"), "Informe a competência"),
  tipo: z.enum(["INSS", "FGTS", "Impostos", "Outros"]),
  descricao: z.string().trim().min(1).max(1000),
  valor_centavos: dinheiro,
  vencimento: dataCivil,
});
export type AcaoFinanceira =
  "venda" | "receber" | "encargo" | "pagar_encargo" | "editar_venda" | "editar_encargo";
export function validarOperacao(acao: AcaoFinanceira, dados: unknown) {
  if (acao === "venda") return vendaSchema.parse(dados);
  if (acao === "receber") return receberSchema.parse(dados);
  if (acao === "encargo") return encargoSchema.parse(dados);
  if (acao === "editar_venda") return editarVendaSchema.parse(dados);
  if (acao === "editar_encargo") return editarEncargoSchema.parse(dados);
  return pagarEncargoSchema.parse(dados);
}
/** Parse decimal strings directly, never multiply a floating monetary value. */
export function lerCentavos(texto: string): number {
  const s = texto.trim().replace(",", ".");
  if (!/^\d{1,11}(\.\d{1,2})?$/.test(s))
    throw new Error(
      "Informe valor não negativo com até duas casas decimais, sem separador de milhar.",
    );
  const [inteiro = "", decimal = ""] = s.split(".");
  const c = Number(inteiro) * 100 + Number(decimal.padEnd(2, "0"));
  if (!Number.isSafeInteger(c) || c > limiteCentavos) throw new Error("Valor acima do limite.");
  return c;
}
export const moeda = (c: number) =>
  (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export type Receita = {
  id: string;
  empresa_id: string;
  cliente_nome: string;
  cliente_documento: string;
  carga: string;
  data: string;
  valor_centavos: number;
};
export type Recebimento = {
  id: string;
  empresa_id: string;
  receita_id: string;
  data: string;
  valor_centavos: number;
  historico: string;
};
export type Encargo = {
  id: string;
  empresa_id: string;
  competencia: string;
  tipo: string;
  descricao: string;
  valor_centavos: number;
  vencimento: string;
  pago_em: string | null;
};
export type TotaisFinanceiros = {
  vendido: number;
  recebido: number;
  a_receber: number;
  encargos_previstos: number;
  encargos_pagos: number;
  encargos_pendentes: number;
};
export const totaisVazios: TotaisFinanceiros = {
  vendido: 0,
  recebido: 0,
  a_receber: 0,
  encargos_previstos: 0,
  encargos_pagos: 0,
  encargos_pendentes: 0,
};
export function periodoMes(mes: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) throw new Error("Selecione um mês válido.");
  const inicio = mes + "-01";
  const fim = new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0))
    .toISOString()
    .slice(0, 10);
  return { inicio, fim };
}
export function resumoReceita(r: Receita, recebimentos: Recebimento[], ate?: string) {
  const recebido = recebimentos
    .filter(
      (p) => p.empresa_id === r.empresa_id && p.receita_id === r.id && (!ate || p.data <= ate),
    )
    .reduce((s, p) => s + p.valor_centavos, 0);
  const saldo = r.valor_centavos - recebido;
  return { recebido, saldo, status: saldo === 0 ? "pago" : recebido > 0 ? "parcial" : "pendente" };
}
export function conferirRecebimento(r: Receita, recebimentos: Recebimento[], valor: number) {
  const { saldo } = resumoReceita(r, recebimentos);
  if (!Number.isSafeInteger(valor) || valor <= 0 || valor > saldo)
    throw new Error("Recebimento acima do saldo ou valor inválido.");
  return saldo - valor;
}
export function totaisDoPeriodo(
  empresa: string,
  mes: string,
  receitas: Receita[],
  recebimentos: Recebimento[],
  encargos: Encargo[],
): TotaisFinanceiros {
  const { inicio, fim } = periodoMes(mes);
  const r = receitas.filter((x) => x.empresa_id === empresa),
    p = recebimentos.filter((x) => x.empresa_id === empresa),
    e = encargos.filter((x) => x.empresa_id === empresa);
  const dentro = (d: string) => d >= inicio && d <= fim;
  const soma = (a: { valor_centavos: number }[]) => a.reduce((s, x) => s + x.valor_centavos, 0);
  return {
    vendido: soma(r.filter((x) => dentro(x.data))),
    recebido: soma(p.filter((x) => dentro(x.data))),
    a_receber: soma(r.filter((x) => x.data <= fim)) - soma(p.filter((x) => x.data <= fim)),
    encargos_previstos: soma(e.filter((x) => dentro(x.competencia))),
    encargos_pagos: soma(e.filter((x) => x.pago_em && dentro(x.pago_em))),
    encargos_pendentes: soma(
      e.filter((x) => x.competencia <= fim && (!x.pago_em || x.pago_em > fim)),
    ),
  };
}
