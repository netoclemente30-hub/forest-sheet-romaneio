import { erroDaTransacao } from "./offline/rejeicao";
import { supabase } from "@/integrations/supabase/client";
import { empresaIdGravacao } from "./empresa";
import type { LogCapturado } from "./registro";
import type { Json } from "@/integrations/supabase/types";

export type CabecalhoRomaneio = {
  placa: string; julieta: string; motorista: string; cpf: string; data: string;
  descricao_rota?: string;
  cliente?: Record<string, string> | null;
};
export type ClienteRomaneio = {
  nome: string; documento: string; logradouro: string; numero: string; complemento: string;
  bairro: string; municipio: string; uf: string; cep: string;
};

/** A carga e a baixa das toras são realizadas pela mesma transação no banco. */
export async function salvarRomaneioNoBanco(
  cab: CabecalhoRomaneio, plaquetas: number[], log: LogCapturado,
  empresaSalva?: string | null, operacaoSalva?: string,
): Promise<string> {
  const empresaConfigurada = empresaSalva ?? empresaIdGravacao().empresa_id;
  let empresa = empresaConfigurada;
  if (!empresa) {
    const { data, error } = await supabase.rpc("minha_empresa");
    if (error) throw erroDaTransacao(error);
    empresa = data ?? undefined;
  }
  if (!empresa) throw new Error("Escolha uma empresa antes de criar a carga");
  const operacao = log.operacao_id ?? operacaoSalva;
  if (!operacao) throw new Error("Identificador de operação ausente");
  const { data: id, error } = await supabase.rpc("salvar_romaneio_toras", {
    _empresa: empresa, _cab: cab as unknown as Json,
    _plaquetas: plaquetas, _operacao: operacao, _log: log as unknown as Json,
  });
  if (error) throw erroDaTransacao(error);
  if (!id) throw new Error("A carga não retornou identificador");
  // Cadastros auxiliares não podem provocar nova baixa de toras em uma repetição da fila.
  const veiculo = async (placa: string, tipo: string) => {
    if (!placa.trim()) return;
    const { error } = await supabase.from("veiculos").upsert({
      placa: placa.trim().toUpperCase(), tipo, empresa_id: empresa,
    }, { onConflict: "empresa_id,placa,tipo", ignoreDuplicates: true });
    if (error) console.warn("Cadastro auxiliar de veículo:", error.message);
  };
  await Promise.all([
    veiculo(cab.placa, "caminhao"), veiculo(cab.julieta, "reboque"),
    cab.motorista.trim() ? supabase.from("motoristas").upsert({
      nome: cab.motorista.trim(), cpf: cab.cpf.trim() || null, empresa_id: empresa,
    }, { onConflict: "empresa_id,nome", ignoreDuplicates: true }).then(({ error }) => {
      if (error) console.warn("Cadastro auxiliar de motorista:", error.message);
    }) : Promise.resolve(),
  ]);
  return id;
}

/** Corrige carga e vínculos na mesma transação; o servidor valida empresa e recebimento. */
export async function editarRomaneioNoBanco(
  id: string, cab: CabecalhoRomaneio, plaquetas: number[], log: LogCapturado, empresa: string,
): Promise<string> {
  const operacao = log.operacao_id;
  if (!operacao) throw new Error("Identificador de operação ausente");
  const { data: idSalvo, error } = await supabase.rpc("editar_romaneio_toras", {
    _empresa: empresa, _id: id, _cab: cab as unknown as Json,
    _plaquetas: plaquetas, _operacao: operacao, _log: log as unknown as Json,
  });
  if (error) throw erroDaTransacao(error);
  if (!idSalvo) throw new Error("A edição não retornou o romaneio");
  return idSalvo;
}
