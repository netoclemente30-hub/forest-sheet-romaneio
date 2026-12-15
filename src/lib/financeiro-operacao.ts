import { idb } from "./offline/db";
import type { AcaoFinanceira } from "./financeiro-receitas";
export type OperacaoFinanceira = {
  id: string;
  empresa: string;
  usuario: string;
  acao: AcaoFinanceira;
  dados: unknown;
};
const prefixo = (empresa: string, usuario: string) => `financeiro-operacao:${usuario}:${empresa}:`;
export async function guardarOperacao(o: OperacaoFinanceira) {
  await idb.put("cache", o, prefixo(o.empresa, o.usuario) + o.id);
}
export async function removerOperacao(o: OperacaoFinanceira) {
  await idb.del("cache", prefixo(o.empresa, o.usuario) + o.id);
}
export async function operacoesPendentes(empresa: string, usuario: string) {
  const chaves = (await idb.keys("cache")).filter((k) =>
    String(k).startsWith(prefixo(empresa, usuario)),
  );
  const dados = await Promise.all(chaves.map((k) => idb.get<OperacaoFinanceira>("cache", k)));
  return dados.filter(
    (o): o is OperacaoFinanceira => !!o && o.empresa === empresa && o.usuario === usuario,
  );
}
