import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { EditarFinanceiro, type RegistroEditavel } from "./EditarFinanceiro";
import {
  carregarMovimentoFinanceiro,
  registrarMovimentoFinanceiro,
} from "@/lib/financeiro-receitas-dados";
import {
  conferirRecebimento,
  lerCentavos,
  moeda,
  periodoMes,
  resumoReceita,
  validarOperacao,
  type AcaoFinanceira,
  type Receita,
} from "@/lib/financeiro-receitas";
import {
  guardarOperacao,
  operacoesPendentes,
  removerOperacao,
  type OperacaoFinanceira,
} from "@/lib/financeiro-operacao";
import { gerarRelatorioFinanceiro } from "@/lib/financeiro-exportacao";
import { carregarPagamentosRelatorio } from "@/lib/relatorio-geral-dados";
import { salvarArquivo, type ArquivoGerado } from "@/lib/arquivo";
import { fila } from "@/lib/offline/fila";

type Props = {
  empresa: string;
  usuario: string;
  mes: string;
  modo: "receitas" | "encargos" | "relatorio";
  somenteConsulta: boolean;
};
const hoje = () => new Date().toISOString().slice(0, 10);
export function ReceitasEncargosFinanceiros({
  empresa,
  usuario,
  mes,
  modo,
  somenteConsulta,
}: Props) {
  const qc = useQueryClient();
  const key = ["movimento-financeiro", empresa, usuario, mes];
  const pendKey = ["operacoes-financeiras", empresa, usuario];
  const query = useQuery({
    queryKey: key,
    queryFn: () => carregarMovimentoFinanceiro(empresa, mes),
    enabled: !!empresa && !!usuario && !!mes,
    retry: false,
  });
  const pendentes = useQuery({
    queryKey: pendKey,
    queryFn: () => operacoesPendentes(empresa, usuario),
    enabled: !!empresa && !!usuario,
    retry: false,
  });
  const [novo, setNovo] = useState(false);
  const [editando, setEditando] = useState<RegistroEditavel | null>(null);
  const [selecionada, setSelecionada] = useState<Receita | null>(null);
  const [quitar, setQuitar] = useState(false);
  const [nome, setNome] = useState("");
  const [documento, setDocumento] = useState("");
  const [carga, setCarga] = useState("");
  const [data, setData] = useState(hoje);
  const [valor, setValor] = useState("");
  const [inicial, setInicial] = useState("0");
  const [historico, setHistorico] = useState("");
  const [competencia, setCompetencia] = useState(mes);
  const [tipo, setTipo] = useState("INSS");
  const [descricao, setDescricao] = useState("");
  const [vencimento, setVencimento] = useState(hoje);
  const [pagoEm, setPagoEm] = useState("");
  const [pagandoEncargo, setPagandoEncargo] = useState("");
  const [busca, setBusca] = useState("");
  const [status, setStatus] = useState("todos");
  const [filtroTipo, setFiltroTipo] = useState("todos");
  const [arquivo, setArquivo] = useState<ArquivoGerado | null>(null);
  const [gerando, setGerando] = useState(false);
  const trava = useRef(false);
  const d = query.data;
  const indisponivel =
    somenteConsulta ||
    !d ||
    d.offline ||
    query.isError ||
    pendentes.isPending ||
    pendentes.isError ||
    !!pendentes.data?.length;
  const mutation = useMutation({
    mutationFn: async (o: OperacaoFinanceira) => {
      // Invalid local inputs have never reached the server and must not block retries.
      try {
        validarOperacao(o.acao, o.dados);
      } catch (e) {
        await removerOperacao(o);
        throw e;
      }
      await guardarOperacao(o); // Durable before the first request; replay always keeps the key and payload.
      try {
        await registrarMovimentoFinanceiro(o.empresa, o.id, o.acao, o.dados);
      } catch (e) {
        if ((e as { rejeicaoConfirmada?: boolean }).rejeicaoConfirmada) await removerOperacao(o);
        throw e;
      }
      await removerOperacao(o);
    },
    onSuccess: () => {
      toast.success("Registro confirmado.");
      setNovo(false);
      setEditando(null);
      setSelecionada(null);
      setPagandoEncargo("");
      setValor("");
      setInicial("0");
      setHistorico("");
      setArquivo(null);
    },
    onError: (e) =>
      toast.error(
        e instanceof Error
          ? e.message
          : "Não foi possível confirmar. Tente novamente com a mesma operação.",
      ),
    onSettled: async () => {
      trava.current = false;
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["movimento-financeiro", empresa, usuario] }),
        qc.invalidateQueries({ queryKey: pendKey }),
      ]);
    },
  });
  async function enviar(acao: AcaoFinanceira, dados: unknown) {
    if (trava.current || indisponivel) return;
    trava.current = true;
    mutation.mutate({ id: crypto.randomUUID(), empresa, usuario, acao, dados });
  }
  function salvarVenda() {
    try {
      void enviar("venda", {
        cliente_nome: nome,
        cliente_documento: documento,
        carga,
        data,
        valor_centavos: lerCentavos(valor),
        inicial_centavos: lerCentavos(inicial),
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Confira os valores.");
    }
  }
  function salvarRecebimento() {
    if (!selecionada || !d) return;
    try {
      const c = quitar ? resumoReceita(selecionada, d.recebimentos).saldo : lerCentavos(valor);
      conferirRecebimento(selecionada, d.recebimentos, c);
      void enviar("receber", {
        receita_id: selecionada.id,
        data,
        valor_centavos: c,
        historico,
        quitar,
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Confira o recebimento.");
    }
  }
  function salvarEncargo() {
    try {
      void enviar("encargo", {
        competencia: competencia + "-01",
        tipo,
        descricao,
        valor_centavos: lerCentavos(valor),
        vencimento,
        pago_em: pagoEm,
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Confira o valor.");
    }
  }
  async function exportar(formato: "pdf" | "excel") {
    if (!d || d.offline) return;
    setGerando(true);
    setArquivo(null);
    try {
      if (pendentes.isPending || pendentes.isError || pendentes.data?.length)
        throw new Error("Confirme as operações financeiras pendentes antes de gerar o relatório.");
      const filaLocal = await fila().listar();
      if (
        filaLocal.some(
          (item) => item.op.tipo === "folha_pagamento" && item.op.empresa_id === empresa,
        )
      )
        throw new Error("Sincronize os pagamentos da folha pendentes antes de gerar o relatório.");
      const receitasAtualizadas = await carregarMovimentoFinanceiro(empresa, mes);
      if (receitasAtualizadas.offline)
        throw new Error("Sem conexão: não foi possível conferir todos os dados do relatório.");
      const movimentoCompleto = await carregarPagamentosRelatorio(empresa, mes);
      setArquivo(
        await gerarRelatorioFinanceiro(
          { ...receitasAtualizadas, ...movimentoCompleto, empresa, mes },
          formato,
        ),
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível gerar o relatório.");
    } finally {
      setGerando(false);
    }
  }
  if (!empresa)
    return <p role="status">Selecione uma empresa no topo para consultar receitas e encargos.</p>;
  const { fim } = periodoMes(mes || hoje().slice(0, 7));
  const vendas = (d?.receitas ?? []).filter(
    (r) =>
      (!mes || r.data.startsWith(mes)) &&
      `${r.cliente_nome} ${r.carga}`.toLocaleLowerCase().includes(busca.toLocaleLowerCase()) &&
      (status === "todos" || resumoReceita(r, d?.recebimentos ?? []).status === status),
  );
  const encargos = (d?.encargos ?? []).filter(
    (e) =>
      (!mes || e.competencia.startsWith(mes)) &&
      (filtroTipo === "todos" || e.tipo === filtroTipo) &&
      `${e.tipo} ${e.descricao}`.toLocaleLowerCase().includes(busca.toLocaleLowerCase()) &&
      (status === "todos" || (e.pago_em ? "pago" : "pendente") === status),
  );
  const bloqueado = indisponivel || mutation.isPending;
  return (
    <section
      aria-label={
        modo === "receitas"
          ? "Receitas financeiras"
          : modo === "encargos"
            ? "Impostos e encargos trabalhistas"
            : "Relatório de receitas e encargos"
      }
      className="space-y-4"
    >
      <div className="rounded-xl border bg-card p-4 space-y-2">
        <h2 className="text-xl font-semibold">
          {modo === "receitas"
            ? "Receitas"
            : modo === "encargos"
              ? "Impostos e encargos trabalhistas"
              : "Receitas, impostos e encargos no período"}
        </h2>
        <p className="text-sm text-muted-foreground">
          Cadastrar, receber, quitar e confirmar pagamentos exige internet. Consultas offline usam
          somente a última cópia deste aparelho; não alteram a fila existente.
        </p>
        <p className="text-sm text-muted-foreground">
          Conferir valores e competências com o contador. Provisões de folha, 13º, férias e acerto
          são estimativas: não geram recolhimento nem entram automaticamente nestes pagamentos.
        </p>
        {somenteConsulta && <p role="status">Seu cargo pode apenas consultar estas abas.</p>}
        {d?.offline && (
          <p role="status">
            Sem internet: cópia local possivelmente incompleta ou desatualizada; totais oficiais e
            exportações indisponíveis.
          </p>
        )}
      </div>
      {(query.isPending || pendentes.isPending) && (
        <p role="status">Carregando receitas e encargos…</p>
      )}
      {(query.isError || pendentes.isError) && (
        <p role="alert">
          Não foi possível conferir os registros. Nenhum novo lançamento será enviado.{" "}
          <Button
            variant="outline"
            onClick={() => {
              void query.refetch();
              void pendentes.refetch();
            }}
          >
            Tentar consultar novamente
          </Button>
        </p>
      )}
      {pendentes.data?.map((o) => (
        <div key={o.id} role="status" className="rounded border p-4 space-y-2">
          <p>
            Operação {o.acao} aguardando confirmação. O conteúdo e a chave estão preservados neste
            aparelho.
          </p>
          <Button
            disabled={mutation.isPending || somenteConsulta || d?.offline}
            onClick={() => {
              if (trava.current) return;
              trava.current = true;
              mutation.mutate(o);
            }}
          >
            Tentar confirmar a mesma operação
          </Button>
        </div>
      ))}
      {d && !d.offline && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(modo === "encargos"
            ? [
                ["Previsto por competência", d.totais.encargos_previstos],
                ["Pago efetivamente no mês", d.totais.encargos_pagos],
                ["Pendente até fim do mês", d.totais.encargos_pendentes],
              ]
            : [
                ["Vendido no mês", d.totais.vendido],
                ["Recebido no mês (todas as vendas)", d.totais.recebido],
                ["Carteira a receber em " + fim, d.totais.a_receber],
                ...(modo === "relatorio"
                  ? [
                      ["Encargos previstos", d.totais.encargos_previstos],
                      ["Encargos pagos no mês", d.totais.encargos_pagos],
                      ["Encargos pendentes no fim", d.totais.encargos_pendentes],
                    ]
                  : []),
              ]
          ).map(([titulo, total]) => (
            <div key={String(titulo)} className="rounded-xl border bg-card p-4">
              <p className="text-sm text-muted-foreground">{titulo}</p>
              <strong className="text-xl">{moeda(Number(total))}</strong>
            </div>
          ))}
        </div>
      )}
      {modo === "relatorio" ? (
        <div className="rounded-xl border p-4 space-y-3">
          <p>
            Período {mes}-01 a {fim}. Vendas seguem a data da venda; recebimentos e pagamentos
            seguem a data efetiva. Saldos da carteira consideram todo o histórico até o fim do mês,
            não apenas vendas novas.
          </p>
          <p className="text-sm text-muted-foreground">
            O arquivo reúne receitas, encargos, lançamentos, pagamentos da folha e registros de 13º,
            férias e acertos. Valores lançados e pagos podem se referir à mesma obrigação; confira
            os quadros com o contador antes de somá-los.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button disabled={!d || d.offline || gerando} onClick={() => void exportar("pdf")}>
              Preparar PDF financeiro geral
            </Button>
            <Button
              variant="outline"
              disabled={!d || d.offline || gerando}
              onClick={() => void exportar("excel")}
            >
              Preparar Excel financeiro geral
            </Button>
          </div>
          {arquivo && (
            <Button onClick={() => void salvarArquivo(arquivo)}>
              Salvar ou compartilhar {arquivo.nome}
            </Button>
          )}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-3 items-end">
            <label className="text-sm">
              Buscar cliente, carga ou descrição
              <Input value={busca} onChange={(e) => setBusca(e.target.value)} maxLength={200} />
            </label>
            <label className="text-sm">
              Situação
              <select
                className="block border rounded p-2 bg-background"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="todos">Todas</option>
                <option value="pendente">Pendente</option>
                {modo === "receitas" && <option value="parcial">Parcial</option>}
                <option value="pago">Pago</option>
              </select>
            </label>
            {modo === "encargos" && (
              <label className="text-sm">
                Filtrar tipo
                <select
                  className="block border rounded p-2 bg-background"
                  value={filtroTipo}
                  onChange={(e) => setFiltroTipo(e.target.value)}
                >
                  {["todos", "INSS", "FGTS", "Impostos", "Outros"].map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <Button
              disabled={bloqueado}
              onClick={() => {
                setNovo(!novo);
                setEditando(null);
                setSelecionada(null);
                setPagandoEncargo("");
                setValor("");
                setPagoEm("");
              }}
            >
              {modo === "receitas" ? "Cadastrar venda / carga" : "Lançar imposto ou encargo"}
            </Button>
          </div>
          {editando && (
            <EditarFinanceiro
              key={`${editando.tipo}:${editando.registro.id}`}
              item={editando}
              bloqueado={bloqueado}
              confirmar={(acao, dados) => void enviar(acao, dados)}
              cancelar={() => setEditando(null)}
            />
          )}
          {novo && (
            <form
              className="rounded-xl border p-4 grid grid-cols-1 sm:grid-cols-2 gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                if (modo === "receitas") salvarVenda();
                else salvarEncargo();
              }}
            >
              <fieldset disabled={bloqueado} className="contents">
                {modo === "receitas" ? (
                  <>
                    <label>
                      Cliente existente
                      <select
                        className="block border rounded p-2 bg-background w-full"
                        defaultValue=""
                        onChange={(e) => {
                          const c = d?.clientes[Number(e.target.value)];
                          if (c && e.target.value !== "") {
                            setNome(c.nome);
                            setDocumento(c.documento ?? "");
                          }
                        }}
                      >
                        <option value="">Identificar novo cliente</option>
                        {d?.clientes.map((c, i) => (
                          <option key={c.documento || c.nome} value={i}>
                            {c.nome} {c.documento}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Nome do cliente
                      <Input
                        required
                        maxLength={200}
                        value={nome}
                        onChange={(e) => setNome(e.target.value)}
                      />
                    </label>
                    <label>
                      Documento do cliente (opcional)
                      <Input
                        maxLength={40}
                        value={documento}
                        onChange={(e) => setDocumento(e.target.value)}
                      />
                    </label>
                    <label>
                      Identificação da carga
                      <Input
                        required
                        maxLength={200}
                        value={carga}
                        onChange={(e) => setCarga(e.target.value)}
                      />
                    </label>
                    <label>
                      Data da venda
                      <Input
                        required
                        type="date"
                        value={data}
                        onChange={(e) => setData(e.target.value)}
                      />
                    </label>
                    <label>
                      Valor total vendido (R$)
                      <Input
                        required
                        inputMode="decimal"
                        value={valor}
                        onChange={(e) => setValor(e.target.value)}
                      />
                    </label>
                    <label>
                      Recebido inicialmente (R$; pode ser zero)
                      <Input
                        required
                        inputMode="decimal"
                        value={inicial}
                        onChange={(e) => setInicial(e.target.value)}
                      />
                    </label>
                  </>
                ) : (
                  <>
                    <label>
                      Competência
                      <Input
                        required
                        type="month"
                        value={competencia}
                        onChange={(e) => setCompetencia(e.target.value)}
                      />
                    </label>
                    <label>
                      Tipo do encargo
                      <select
                        className="block border rounded p-2 bg-background w-full"
                        value={tipo}
                        onChange={(e) => setTipo(e.target.value)}
                      >
                        {["INSS", "FGTS", "Impostos", "Outros"].map((t) => (
                          <option key={t}>{t}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Descrição
                      <Input
                        required
                        maxLength={1000}
                        value={descricao}
                        onChange={(e) => setDescricao(e.target.value)}
                      />
                    </label>
                    <label>
                      Valor da obrigação (R$)
                      <Input
                        required
                        inputMode="decimal"
                        value={valor}
                        onChange={(e) => setValor(e.target.value)}
                      />
                    </label>
                    <label>
                      Vencimento
                      <Input
                        required
                        type="date"
                        value={vencimento}
                        onChange={(e) => setVencimento(e.target.value)}
                      />
                    </label>
                    <label>
                      Data de pagamento (vazia = pendente)
                      <Input
                        type="date"
                        value={pagoEm}
                        onChange={(e) => setPagoEm(e.target.value)}
                      />
                    </label>
                  </>
                )}
                <Button type="submit">
                  {mutation.isPending
                    ? "Confirmando…"
                    : modo === "receitas"
                      ? "Confirmar venda"
                      : "Confirmar obrigação"}
                </Button>
              </fieldset>
            </form>
          )}
          {modo === "receitas" && (
            <div className="space-y-3">
              {vendas.map((r) => {
                const s = resumoReceita(r, d?.recebimentos ?? []);
                return (
                  <article key={r.id} className="border rounded-xl bg-card p-4 space-y-2">
                    <h3 className="font-semibold">
                      {r.cliente_nome} · {r.carga}
                    </h3>
                    <p className="text-sm">
                      {r.data} · {r.cliente_documento} · {s.status}
                    </p>
                    <p>
                      Vendido: {moeda(r.valor_centavos)} · Recebido: {moeda(s.recebido)} · Saldo:{" "}
                      {moeda(s.saldo)}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="outline"
                        disabled={bloqueado}
                        onClick={() => {
                          setNovo(false);
                          setSelecionada(null);
                          setEditando({
                            tipo: "venda",
                            registro: r,
                            recebimentos: d?.recebimentos ?? [],
                          });
                        }}
                      >
                        Editar venda
                      </Button>
                      <Button
                        disabled={bloqueado || s.saldo <= 0}
                        onClick={() => {
                          setSelecionada(r);
                          setEditando(null);
                          setQuitar(false);
                          setNovo(false);
                          setValor("");
                          setHistorico("");
                          setData(hoje());
                        }}
                      >
                        Registrar recebimento
                      </Button>
                      <Button
                        variant="outline"
                        disabled={bloqueado || s.saldo <= 0}
                        onClick={() => {
                          setSelecionada(r);
                          setEditando(null);
                          setQuitar(true);
                          setNovo(false);
                          setHistorico("Quitação do saldo restante");
                          setData(hoje());
                        }}
                      >
                        Quitar saldo restante
                      </Button>
                    </div>
                    <details>
                      <summary>Histórico de recebimentos</summary>
                      <ul className="text-sm space-y-1 mt-2">
                        {d?.recebimentos
                          .filter((p) => p.receita_id === r.id)
                          .sort((a, b) => a.data.localeCompare(b.data) || a.id.localeCompare(b.id))
                          .map((p) => (
                            <li key={p.id}>
                              {p.data} · {moeda(p.valor_centavos)} · {p.historico}
                            </li>
                          ))}
                      </ul>
                    </details>
                  </article>
                );
              })}
              {!vendas.length && d && (
                <p>
                  Nenhuma venda corresponde aos filtros. Para receber uma venda antiga, selecione o
                  mês da venda no topo.
                </p>
              )}
            </div>
          )}
          {selecionada && (
            <form
              className="border rounded-xl p-4 space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                salvarRecebimento();
              }}
            >
              <h3 className="font-semibold">
                {quitar ? "Quitar" : "Receber"}: {selecionada.cliente_nome} · {selecionada.carga}
              </h3>
              <fieldset disabled={bloqueado} className="space-y-3">
                <label className="block">
                  Data do recebimento
                  <Input
                    required
                    type="date"
                    min={selecionada.data}
                    value={data}
                    onChange={(e) => setData(e.target.value)}
                  />
                </label>
                {quitar ? (
                  <p>
                    Será quitado o saldo atualizado no servidor, mesmo se outro recebimento ocorrer
                    simultaneamente.
                  </p>
                ) : (
                  <label className="block">
                    Valor do recebimento (R$)
                    <Input
                      required
                      inputMode="decimal"
                      value={valor}
                      onChange={(e) => setValor(e.target.value)}
                    />
                  </label>
                )}
                <label className="block">
                  Histórico do recebimento
                  <Input
                    required
                    maxLength={1000}
                    value={historico}
                    onChange={(e) => setHistorico(e.target.value)}
                  />
                </label>
                <Button type="submit">Confirmar recebimento</Button>
              </fieldset>
            </form>
          )}
          {modo === "encargos" && (
            <div className="space-y-3">
              <p className="font-semibold">
                Total das obrigações filtradas:{" "}
                {moeda(encargos.reduce((s, e) => s + e.valor_centavos, 0))}
              </p>
              {encargos.map((e) => (
                <article key={e.id} className="border rounded-xl bg-card p-4 space-y-2">
                  <h3 className="font-semibold">
                    {e.tipo} · {e.descricao}
                  </h3>
                  <p>
                    {e.competencia.slice(0, 7)} · {moeda(e.valor_centavos)} · Vencimento{" "}
                    {e.vencimento} · {e.pago_em ? `Pago em ${e.pago_em}` : "pendente"}
                  </p>
                  <Button
                    variant="outline"
                    disabled={bloqueado}
                    onClick={() => {
                      setNovo(false);
                      setPagandoEncargo("");
                      setEditando({ tipo: "encargo", registro: e });
                    }}
                  >
                    Editar encargo
                  </Button>
                  <Button
                    disabled={bloqueado || !!e.pago_em}
                    onClick={() => {
                      setPagandoEncargo(e.id);
                      setEditando(null);
                      setPagoEm(hoje());
                      setNovo(false);
                    }}
                  >
                    Registrar pagamento
                  </Button>
                </article>
              ))}
              {!encargos.length && d && <p>Nenhuma obrigação corresponde aos filtros.</p>}
            </div>
          )}
          {pagandoEncargo && (
            <form
              className="border rounded-xl p-4 space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                void enviar("pagar_encargo", { encargo_id: pagandoEncargo, pago_em: pagoEm });
              }}
            >
              <label>
                Data do pagamento efetivo
                <Input
                  required
                  type="date"
                  disabled={bloqueado}
                  value={pagoEm}
                  onChange={(e) => setPagoEm(e.target.value)}
                />
              </label>
              <Button disabled={bloqueado} type="submit">
                Confirmar pagamento do encargo
              </Button>
            </form>
          )}
        </>
      )}
    </section>
  );
}
