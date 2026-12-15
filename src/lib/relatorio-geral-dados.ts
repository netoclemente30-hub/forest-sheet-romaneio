import { supabase } from "@/integrations/supabase/client";
import { periodoMes } from "./financeiro-receitas";

export type LancamentoGeral = {
  id: string;
  empresa_id: string;
  subaba: string;
  titulo: string;
  categoria: string;
  descricao: string;
  valor: number;
  data: string;
  status: string;
  detalhes?: { tipo_registro?: string; colaborador_id?: string } | null;
};
export type FolhaGeral = {
  empresa_id: string;
  colaborador_id: string;
  fechamento_id: string;
  data_pagamento: string;
  competencia: string;
  tipo: string;
  valor: number;
  forma: string;
};
export type ProvisaoGeral = {
  empresa_id: string;
  colaborador_id: string;
  pago_em: string;
  tipo: string;
  referencia_ano_ou_periodo: string;
  valor_liquido: number;
  eh_historico: boolean;
};

// Do not silently produce an incomplete report when either source is inaccessible.
export async function carregarPagamentosRelatorio(empresa: string, mes: string) {
  const { inicio, fim } = periodoMes(mes);
  const folha: FolhaGeral[] = [];
  const provisoes: ProvisaoGeral[] = [];
  const lancamentos: LancamentoGeral[] = [];
  for (let offset = 0; ;) {
    const { data, error } = await supabase
      .from("financeiro_lancamentos")
      .select("id,empresa_id,subaba,titulo,categoria,descricao,valor,data,status,detalhes")
      .eq("empresa_id", empresa)
      .order("id")
      .range(offset, offset + 499);
    if (error)
      throw new Error(`Não foi possível carregar os lançamentos financeiros: ${error.message}`);
    lancamentos.push(...(data as unknown as LancamentoGeral[]));
    if (!data.length) break;
    offset += data.length;
  }
  for (let offset = 0; ;) {
    const { data, error } = await supabase
      .from("folha_pagamentos")
      .select("empresa_id,colaborador_id,fechamento_id,data_pagamento,competencia,tipo,valor,forma")
      .eq("empresa_id", empresa)
      .gte("data_pagamento", inicio)
      .lte("data_pagamento", fim)
      .order("operacao_id")
      .range(offset, offset + 499);
    if (error) throw new Error(`Não foi possível carregar pagamentos da folha: ${error.message}`);
    folha.push(...data);
    if (!data.length) break;
    offset += data.length;
  }
  for (let offset = 0; ;) {
    const { data, error } = await supabase
      .from("provisoes_pagamentos")
      .select(
        "empresa_id,colaborador_id,pago_em,tipo,referencia_ano_ou_periodo,valor_liquido,eh_historico",
      )
      .eq("empresa_id", empresa)
      .gte("pago_em", inicio)
      .lte("pago_em", fim)
      .order("id")
      .range(offset, offset + 499);
    if (error)
      throw new Error(
        `Não foi possível carregar pagamentos de 13º, férias e acertos: ${error.message}`,
      );
    provisoes.push(...data);
    if (!data.length) break;
    offset += data.length;
  }
  return { lancamentos, folha, provisoes };
}
