import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { carregarMovimentoFinanceiro } from "@/lib/financeiro-receitas-dados";
import { operacoesPendentes } from "@/lib/financeiro-operacao";
import { fichasClientes, gerarRelatorioCliente } from "@/lib/clientes-financeiro";
import { moeda } from "@/lib/financeiro-receitas";
import { salvarArquivo, type ArquivoGerado } from "@/lib/arquivo";

type Props = { empresa: string; usuario: string; mes: string };
export function ClientesFinanceiros({ empresa, usuario, mes }: Props) {
  const [busca, setBusca] = useState("");
  const [selecionado, setSelecionado] = useState("");
  const [arquivo, setArquivo] = useState<ArquivoGerado | null>(null);
  const [gerando, setGerando] = useState(false);
  const consulta = useQuery({
    queryKey: ["movimento-financeiro", empresa, usuario, mes],
    queryFn: () => carregarMovimentoFinanceiro(empresa, mes),
    enabled: !!empresa && !!usuario && !!mes,
    retry: false,
  });
  const d = consulta.data;
  const fichas = useMemo(
    () => (d ? fichasClientes(empresa, d.clientes, d.receitas, d.recebimentos) : []),
    [d, empresa],
  );
  const termo = busca.trim().toLocaleLowerCase("pt-BR");
  const visiveis = fichas.filter((f) =>
    `${f.nome} ${f.documento}`.toLocaleLowerCase("pt-BR").includes(termo),
  );
  const ficha = fichas.find((f) => f.chave === selecionado);
  async function preparar(formato: "pdf" | "excel") {
    if (!ficha || gerando) return;
    setGerando(true);
    setArquivo(null);
    try {
      const pendentes = await operacoesPendentes(empresa, usuario);
      if (pendentes.length)
        throw new Error("Confirme as operações financeiras pendentes antes de exportar.");
      const atual = await carregarMovimentoFinanceiro(empresa, mes);
      if (atual.offline) throw new Error("Conecte-se à internet para conferir o relatório.");
      const cliente = fichasClientes(
        empresa,
        atual.clientes,
        atual.receitas,
        atual.recebimentos,
      ).find((f) => f.chave === ficha.chave);
      if (!cliente) throw new Error("Cliente não encontrado. Atualize a lista.");
      setArquivo(await gerarRelatorioCliente(cliente, formato));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível gerar o relatório.");
    } finally {
      setGerando(false);
    }
  }
  if (!empresa) return <p>Selecione uma empresa no topo para consultar os clientes.</p>;
  return (
    <section aria-label="Clientes financeiros" className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold">Clientes</h2>
        <p className="text-sm text-muted-foreground">
          Veja o histórico completo de compras e recebimentos de cada cliente. Para registrar outro
          pagamento, abra Receitas e selecione o mês da venda.
        </p>
      </div>
      {consulta.isPending && <p role="status">Carregando clientes…</p>}
      {consulta.isError && (
        <p role="alert">
          Não foi possível consultar clientes e recebimentos.{" "}
          <Button variant="outline" onClick={() => void consulta.refetch()}>
            Tentar novamente
          </Button>
        </p>
      )}
      {d?.offline && (
        <p role="status">
          Sem internet: exibindo a cópia deste aparelho, que pode estar incompleta ou desatualizada.
          Para exportar, conecte-se.
        </p>
      )}
      <label className="block max-w-sm">
        Buscar cliente por nome ou documento
        <Input value={busca} onChange={(e) => setBusca(e.target.value)} />
      </label>
      <div className="flex flex-wrap gap-2">
        {visiveis.map((f) => (
          <Button
            key={f.chave}
            variant={selecionado === f.chave ? "default" : "outline"}
            onClick={() => {
              setSelecionado(f.chave);
              setArquivo(null);
            }}
          >
            {f.nome}
            {f.documento ? ` · ${f.documento}` : " · sem documento"}
          </Button>
        ))}
      </div>
      {d && !visiveis.length && <p>Nenhum cliente encontrado.</p>}
      {ficha && (
        <div className="rounded-xl border bg-card p-4 space-y-4">
          <h3 className="text-lg font-semibold">Ficha financeira: {ficha.nome}</h3>
          <p className="text-sm text-muted-foreground">
            {ficha.documento
              ? `Documento: ${ficha.documento}`
              : "Sem documento: a identificação é feita apenas pelo nome; confira se não há clientes com nomes iguais."}{" "}
            Vendas com e sem documento ficam separadas.
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              ["Total comprado", ficha.comprado],
              ["Total recebido", ficha.recebido],
              ["Saldo a receber", ficha.saldo],
            ].map(([nome, valor]) => (
              <div className="rounded border p-3" key={String(nome)}>
                <p className="text-sm text-muted-foreground">{nome}</p>
                <strong>{moeda(Number(valor))}</strong>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button disabled={gerando || d?.offline} onClick={() => void preparar("pdf")}>
              Preparar relatório PDF
            </Button>
            <Button
              variant="outline"
              disabled={gerando || d?.offline}
              onClick={() => void preparar("excel")}
            >
              Preparar relatório Excel
            </Button>
            {arquivo && (
              <Button onClick={() => void salvarArquivo(arquivo)}>
                Salvar ou compartilhar {arquivo.nome}
              </Button>
            )}
          </div>
          <h4 className="font-semibold">Vendas e cargas</h4>
          {ficha.vendas.length ? (
            ficha.vendas.map((v) => {
              const pago = ficha.recebimentos
                .filter((p) => p.receita_id === v.id)
                .reduce((s, p) => s + p.valor_centavos, 0);
              return (
                <div key={v.id} className="rounded border p-3">
                  <strong>{v.carga}</strong>
                  <p>
                    {v.data} · Vendido {moeda(v.valor_centavos)} · Recebido {moeda(pago)} · Falta{" "}
                    {moeda(v.valor_centavos - pago)}
                  </p>
                </div>
              );
            })
          ) : (
            <p>Nenhuma venda registrada para este cliente.</p>
          )}
          <h4 className="font-semibold">Histórico de recebimentos</h4>
          {ficha.recebimentos.length ? (
            ficha.recebimentos.map((p) => (
              <p key={p.id}>
                {p.data} · {ficha.vendas.find((v) => v.id === p.receita_id)?.carga} ·{" "}
                {moeda(p.valor_centavos)} · {p.historico}
              </p>
            ))
          ) : (
            <p>Nenhum recebimento registrado.</p>
          )}
        </div>
      )}
    </section>
  );
}
