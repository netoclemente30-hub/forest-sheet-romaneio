import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { comCache } from "./offline/cache";
import { redeDisponivel } from "./offline/conexao";
import { listarCadastrosRomaneio, clientesUnicos } from "./cadastros-empresa";
import { capturarLog } from "./registro";
import {
  periodoMes,
  validarOperacao,
  totaisVazios,
  type AcaoFinanceira,
  type TotaisFinanceiros,
} from "./financeiro-receitas";
export async function carregarMovimentoFinanceiro(empresa: string, mes: string) {
  const { inicio, fim } = periodoMes(mes);
  const tabelas = [
    "financeiro_receitas",
    "financeiro_recebimentos",
    "financeiro_encargos",
  ] as const;
  const [receitas, recebimentos, encargos] = await Promise.all(
    tabelas.map(async (t) => {
      const linhas: NonNullable<Awaited<ReturnType<typeof consulta>>["data"]> = [];
      function consulta(inicioPagina: number) {
        return supabase
          .from(t)
          .select("*")
          .eq("empresa_id", empresa)
          .order("id")
          .range(inicioPagina, inicioPagina + 499);
      }
      const dados = await comCache(
        `movimentos:${t}:${empresa}`,
        async () => {
          for (let offset = 0; ;) {
            const { data, error } = await consulta(offset);
            if (error) throw new Error(error.message);
            if (!data?.length) break;
            linhas.push(...data);
            offset += data.length;
          }
          return linhas;
        },
        empresa,
      );
      return dados.filter((d) => d.empresa_id === empresa);
    }),
  );
  let totais = totaisVazios;
  if (redeDisponivel()) {
    const { data, error } = await supabase.rpc("financeiro_totais", {
      _empresa: empresa,
      _inicio: inicio,
      _fim: fim,
    });
    if (error) throw new Error(error.message);
    totais = data as unknown as TotaisFinanceiros;
  }
  const cadastros = await listarCadastrosRomaneio(empresa);
  return {
    receitas: receitas as import("./financeiro-receitas").Receita[],
    recebimentos: recebimentos as import("./financeiro-receitas").Recebimento[],
    encargos: encargos as import("./financeiro-receitas").Encargo[],
    clientes: clientesUnicos([
      ...cadastros.clientes,
      ...(receitas ?? []).map((r) => ({
        nome: "cliente_nome" in r ? r.cliente_nome : "",
        documento: "cliente_documento" in r ? r.cliente_documento : "",
      })),
    ]),
    totais,
    offline: !redeDisponivel(),
  };
}
export async function registrarMovimentoFinanceiro(
  empresa: string,
  operacao: string,
  acao: AcaoFinanceira,
  entrada: unknown,
) {
  if (!redeDisponivel())
    throw new Error(
      "Esta operação exige internet para validar o saldo e confirmar o registro. Nenhuma operação foi enviada.",
    );
  const dados = validarOperacao(acao, entrada);
  const log = await capturarLog("Financeiro: " + acao, "Receitas e encargos");
  const { data, error } = await supabase.rpc("financeiro_registrar", {
    _empresa: empresa,
    _operacao: operacao,
    _acao: acao,
    _dados: dados as unknown as Json,
    _log: log as unknown as Json,
  });
  if (error) {
    const edicao = acao === "editar_venda" || acao === "editar_encargo";
    const semSuporte =
      edicao && (error.code === "PGRST202" || /operação inválida/i.test(error.message));
    const falha = new Error(
      semSuporte
        ? "O servidor ainda não aceita edições. Confira a aplicação da migration 0063 com o administrador."
        : error.message,
    ) as Error & { rejeicaoConfirmada: boolean };
    falha.rejeicaoConfirmada = semSuporte || /^(22|23|42|P0001)/.test(error.code ?? "");
    throw falha;
  }
  return data;
}
