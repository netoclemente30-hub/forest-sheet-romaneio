import { supabase } from "@/integrations/supabase/client";
import { listarPresencasEmpresa } from "./campo-local";
import type { ColaboradorProvisao, PagamentoProvisao, PresencaProvisao } from "./provisoes";
export type RegistroColaborador = {
  id: string;
  empresa_id: string;
  titulo: string;
  subaba: string;
  criado_em: string;
  detalhes: {
    colaborador_id?: string;
    salario_base?: number;
    data_admissao?: string;
    status?: string;
    tipo_registro?: string;
    vinculo?: string;
  };
};
export function colaboradoresProvisao(
  linhas: RegistroColaborador[],
  empresa: string,
): ColaboradorProvisao[] {
  const cadastros = new Map<string, RegistroColaborador>();
  for (const l of [...linhas].sort(
    (a, b) => a.criado_em.localeCompare(b.criado_em) || a.id.localeCompare(b.id),
  )) {
    if (l.empresa_id !== empresa || l.subaba !== "funcionarios" || !l.detalhes.colaborador_id)
      continue;
    const id = l.detalhes.colaborador_id,
      atual = cadastros.get(id);
    if (
      !atual ||
      l.detalhes.tipo_registro === "cadastro" ||
      atual.detalhes.tipo_registro !== "cadastro"
    )
      cadastros.set(id, l);
  }
  return [...cadastros]
    .map(([id, l]) => ({
      id,
      nome: l.titulo,
      salario: Number(l.detalhes.salario_base ?? 0),
      admissao: l.detalhes.data_admissao ?? "",
      ativo: l.detalhes.status !== "demitido",
      vinculo: l.detalhes.vinculo ?? "nao_informado",
    }))
    .sort((a, b) => a.nome.localeCompare(b.nome) || a.id.localeCompare(b.id));
}
export async function carregarProvisoes(empresa: string, usuario?: string) {
  const pagamentos: PagamentoProvisao[] = [],
    presencas: PresencaProvisao[] = [],
    salarios: { colaborador_id: string; competencia: string; valor: number }[] = [];
  // Continue until an empty page; a project's API cap can be lower than the requested page size.
  for (let inicio = 0; ;) {
    const { data, error } = await supabase
      .from("provisoes_pagamentos")
      .select("*")
      .eq("empresa_id", empresa)
      .order("criado_em")
      .order("id")
      .range(inicio, inicio + 499);
    if (error) throw error;
    if (!data?.length) break;
    pagamentos.push(...(data as PagamentoProvisao[]));
    inicio += data.length;
  }
  for (let inicio = 0; ;) {
    const { data, error } = await supabase
      .from("presencas_diarias")
      .select("id,colaborador_id,funcionario,data,status")
      .eq("empresa_id", empresa)
      .order("data")
      .order("id")
      .range(inicio, inicio + 499);
    if (error) throw error;
    if (!data?.length) break;
    presencas.push(...data);
    inicio += data.length;
  }
  for (let inicio = 0; ;) {
    const { data, error } = await supabase
      .from("folha_pagamentos")
      .select("operacao_id,colaborador_id,competencia,valor")
      .eq("empresa_id", empresa)
      .order("operacao_id")
      .range(inicio, inicio + 499);
    if (error) throw error;
    if (!data?.length) break;
    salarios.push(...data);
    inicio += data.length;
  }
  const locais = usuario ? await listarPresencasEmpresa(empresa, usuario) : [];
  const pendentes = locais.filter((p) => !p.sincronizadaEm).map((p) => p.colaboradorId ?? "");
  return { pagamentos, presencas, salarios, pendentes };
}
