import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { capturarLog, type LogCapturado } from "@/lib/registro";
import { carregarProvisoes } from "@/lib/provisoes-dados";
import {
  calcularAcerto,
  calcularDecimo,
  calcularFerias,
  centavos,
  dataCivil,
  periodosFerias,
  type CalculoProvisao,
  type ColaboradorProvisao,
  type MotivoAcerto,
  type PagamentoProvisao,
  type TipoProvisao,
} from "@/lib/provisoes";
const moeda = (c: number) =>
  (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const rotulos: Record<TipoProvisao, string> = {
  decimo_1: "13º — 1ª parcela",
  decimo_2: "13º — 2ª parcela",
  decimo_unico: "13º — parcela única",
  ferias: "Férias",
  acerto: "Acerto / Rescisão",
};
const motivos: Record<MotivoAcerto, string> = {
  sem_justa_causa: "Sem justa causa",
  pedido_demissao: "Pedido de demissão",
  termino_contrato: "Término de contrato determinado",
  acordo: "Acordo",
  justa_causa: "Justa causa",
};
type Props = {
  empresa: string;
  usuario: string;
  colaboradores: ColaboradorProvisao[];
  somenteConsulta: boolean;
  dadosFinanceirosDisponiveis: boolean;
};
type Tentativa = {
  dados: Omit<PagamentoProvisao, "id" | "registrado_por" | "criado_em">;
  log: LogCapturado;
};
export function ProvisoesFinanceiras({
  empresa,
  usuario,
  colaboradores,
  somenteConsulta,
  dadosFinanceirosDisponiveis,
}: Props) {
  const cliente = useQueryClient(),
    chave = ["provisoes-financeiras", empresa, usuario];
  const [referencia, setReferencia] = useState(() => new Date().toISOString().slice(0, 10));
  const [selecionado, setSelecionado] = useState(""),
    [tipo, setTipo] = useState<TipoProvisao>("decimo_1");
  const [periodoId, setPeriodoId] = useState(""),
    [dias, setDias] = useState("30"),
    [abono, setAbono] = useState(false);
  const [motivo, setMotivo] = useState<MotivoAcerto>("sem_justa_causa"),
    [fgts, setFgts] = useState("");
  const [historico, setHistorico] = useState(false),
    [brutoHistorico, setBrutoHistorico] = useState(""),
    [inssHistorico, setInssHistorico] = useState("0");
  const [pagoEm, setPagoEm] = useState(() => new Date().toISOString().slice(0, 10)),
    [observacoes, setObservacoes] = useState(""),
    [conferido, setConferido] = useState(false);
  const [busca, setBusca] = useState(""),
    [recibo, setRecibo] = useState<PagamentoProvisao | null>(null);
  const tentativa = useRef<Tentativa | null>(null),
    trava = useRef(false);
  const [protegido, setProtegido] = useState(false);
  const consulta = useQuery({
    queryKey: chave,
    queryFn: () => carregarProvisoes(empresa, usuario),
    enabled: !!empresa && !!usuario,
    retry: false,
  });
  const pagamentos = consulta.data?.pagamentos ?? [],
    presencas = consulta.data?.presencas ?? [];
  const colaborador = colaboradores.find((c) => c.id === selecionado);
  const periodos = useMemo(() => {
    try {
      return colaborador ? periodosFerias(colaborador, referencia, presencas, pagamentos) : [];
    } catch {
      return [];
    }
  }, [colaborador, referencia, presencas, pagamentos]);
  const periodo =
    periodos.find((p) => p.referencia === periodoId) ??
    periodos.find((p) => p.saldo > 0) ??
    periodos[0];
  let calculo: CalculoProvisao | null = null,
    erroCalculo = "",
    estimativaFgts: number | null = null,
    multa: number | null = null;
  try {
    if (colaborador) {
      if (!Number.isFinite(colaborador.salario) || colaborador.salario <= 0)
        throw Error("Complete o salário do colaborador no cadastro.");
      dataCivil(colaborador.admissao);
      if (consulta.data?.pendentes?.some((id) => !id || id === colaborador.id))
        throw Error("Sincronize as presenças pendentes deste aparelho antes de calcular.");
      dataCivil(referencia);
      if (
        presencas.some(
          (p) =>
            !p.colaborador_id &&
            p.funcionario?.trim().toLocaleLowerCase() ===
              colaborador.nome.trim().toLocaleLowerCase(),
        )
      )
        throw Error(
          "Há presenças antigas sem vínculo deste colaborador. Confira a identificação antes de calcular.",
        );
      if (colaborador.admissao > referencia) throw Error("A referência é anterior à admissão.");
      if (colaborador.vinculo !== "clt")
        throw Error("Esta simulação é para empregados CLT. Confira o vínculo no cadastro.");
      if (tipo === "ferias") {
        if (!periodo) throw Error("Período de férias indisponível.");
        calculo = calcularFerias(
          colaborador,
          periodo,
          referencia,
          historico ? Math.min(Number(dias), periodo.saldo) : Number(dias),
          abono,
        );
      } else if (tipo === "acerto") {
        const pago = (consulta.data?.salarios ?? [])
          .filter(
            (p) =>
              p.colaborador_id === colaborador.id &&
              p.competencia.slice(0, 7) === referencia.slice(0, 7),
          )
          .reduce((s, p) => s + centavos(Number(p.valor)), 0);
        if (fgts !== "" && (!Number.isFinite(Number(fgts)) || Number(fgts) < 0))
          throw Error("Saldo FGTS inválido.");
        const a = calcularAcerto(
          colaborador,
          referencia,
          motivo,
          presencas,
          pagamentos,
          pago,
          fgts === "" ? undefined : centavos(Number(fgts)),
        );
        calculo = a;
        estimativaFgts = a.fgts;
        multa = a.multa;
      } else calculo = calcularDecimo(colaborador, referencia, tipo, presencas, pagamentos);
    }
  } catch (e) {
    erroCalculo = e instanceof Error ? e.message : "Confira os dados do colaborador.";
  }
  const encerrado = pagamentos.some(
    (p) => p.colaborador_id === selecionado && p.tipo === "acerto" && !p.eh_historico,
  );
  const mutacao = useMutation({
    mutationFn: async (t: Tentativa) => {
      const { data, error } = await supabase.rpc("registrar_provisao_pagamento", {
        _dados: t.dados as unknown as Json,
        _log: t.log as unknown as Json,
      });
      if (error) throw error;
      if (!data) throw Error("Pagamento sem confirmação.");
      return data as PagamentoProvisao;
    },
    retry: false,
    onSuccess: (p) => {
      cliente.setQueryData<Awaited<ReturnType<typeof carregarProvisoes>>>(chave, (atual) =>
        atual
          ? { ...atual, pagamentos: [...atual.pagamentos.filter((a) => a.id !== p.id), p] }
          : atual,
      );
      void cliente.invalidateQueries({ queryKey: chave });
      setRecibo(p);
      tentativa.current = null;
      setProtegido(false);
      setConferido(false);
      toast.success("Registro confirmado. Saldo atualizado.");
    },
    onError: () =>
      toast.error(
        "Não houve confirmação. Tente novamente com a mesma operação; os dados foram preservados.",
      ),
  });
  async function registrar() {
    if (trava.current || mutacao.isPending) return;
    trava.current = true;
    try {
      if (somenteConsulta) throw Error("Seu cargo pode apenas consultar esta seção.");
      if (!navigator.onLine)
        throw Error("Conecte-se à internet para registrar e confirmar o saldo.");
      if (tentativa.current) {
        await mutacao.mutateAsync(tentativa.current);
        return;
      }
      if (!consulta.isSuccess || consulta.isFetching || !dadosFinanceirosDisponiveis)
        throw Error("Aguarde a conferência dos dados da empresa.");
      if (!colaborador || !calculo)
        throw Error(erroCalculo || "Selecione um colaborador com cadastro válido.");
      if (encerrado && !historico)
        throw Error(
          "Há acerto registrado para este colaborador. Confira com o contador antes de novo pagamento.",
        );
      if (!conferido) throw Error("Confirme a conferência dos valores e pagamentos anteriores.");
      dataCivil(pagoEm);
      const bruto = historico ? centavos(Number(brutoHistorico)) : calculo.bruto;
      const inss = historico ? centavos(Number(inssHistorico)) : calculo.inss;
      const liquido = historico ? bruto - (inss ?? 0) : calculo.liquido;
      if (
        !Number.isSafeInteger(bruto) ||
        bruto <= 0 ||
        inss === null ||
        !Number.isSafeInteger(inss) ||
        inss < 0 ||
        liquido === null ||
        !Number.isSafeInteger(liquido) ||
        liquido <= 0
      )
        throw Error(
          "Informe valores positivos válidos; a tabela INSS deve estar disponível para pagamentos calculados.",
        );
      const diasRegistro = tipo === "ferias" ? Number(dias) : 0;
      if (
        !Number.isInteger(diasRegistro) ||
        diasRegistro < 0 ||
        diasRegistro > 30 ||
        (tipo === "ferias" && diasRegistro === 0)
      )
        throw Error("Informe os dias de férias consumidos.");
      const log = await capturarLog("Pagamento de provisão", `${tipo} · ${colaborador.nome}`);
      const dados: Tentativa["dados"] = {
        empresa_id: empresa,
        colaborador_id: colaborador.id,
        tipo,
        referencia_ano_ou_periodo: calculo.referencia,
        valor_bruto: bruto / 100,
        desconto_inss: inss / 100,
        valor_liquido: liquido / 100,
        dias_ferias: diasRegistro,
        abono_pecuniario: tipo === "ferias" && abono,
        motivo_desligamento: tipo === "acerto" ? motivo : null,
        eh_historico: historico,
        chave_idempotencia: log.operacao_id ?? crypto.randomUUID(),
        observacoes: JSON.stringify({
          texto: observacoes,
          nome: colaborador.nome,
          admissao: colaborador.admissao,
          salario: colaborador.salario,
          referencia,
          itens: historico
            ? [{ nome: "Valor histórico informado", centavos: bruto }]
            : calculo.itens,
          abatido: historico ? 0 : calculo.abatido,
          fgts: estimativaFgts,
          multa,
          avisos: calculo.avisos,
        }),
        pago_em: pagoEm,
      };
      tentativa.current = { dados, log };
      setProtegido(true);
      await mutacao.mutateAsync(tentativa.current);
    } catch (e) {
      if (!tentativa.current)
        toast.error(e instanceof Error ? e.message : "Não foi possível registrar.");
    } finally {
      trava.current = false;
    }
  }
  function selecionar(c: ColaboradorProvisao) {
    setSelecionado(c.id);
    setPeriodoId("");
    try {
      const p = periodosFerias(c, referencia, presencas, pagamentos).find((a) => a.saldo > 0);
      setDias(String(p?.saldo ?? 0));
    } catch {
      setDias("0");
    }
    setRecibo(null);
    setConferido(false);
  }
  const nomeRecibo =
    colaboradores.find((c) => c.id === recibo?.colaborador_id)?.nome ?? "Colaborador";
  return (
    <section aria-label="13º, Férias e Acerto" className="space-y-5">
      <div>
        <h2 className="text-xl font-bold">13º, Férias e Acerto</h2>
        <p className="text-sm text-muted-foreground">
          Estimativas CLT por colaborador. Somente pagamentos confirmados e históricos abatem o
          saldo.
        </p>
      </div>
      <p className="rounded-lg border p-3 text-sm" role="note">
        Confira obrigatoriamente com o contador antes de pagar. O simulador não substitui o cálculo
        legal da folha. Sincronize as presenças de todos os aparelhos antes da conferência.
      </p>
      {!dadosFinanceirosDisponiveis && (
        <p role="alert">
          Os cadastros financeiros ainda não foram confirmados na nuvem. Registro bloqueado.
        </p>
      )}
      {!empresa && <p role="alert">Selecione uma empresa no topo para conferir os saldos.</p>}
      {empresa && consulta.isPending && <p role="status">Conferindo presenças e pagamentos…</p>}
      {consulta.isError && (
        <div role="alert">
          Não foi possível conferir o histórico. Nenhum saldo deve ser considerado confirmado.{" "}
          <Button variant="outline" onClick={() => void consulta.refetch()}>
            Tentar carregar novamente
          </Button>
        </div>
      )}
      {somenteConsulta && (
        <p>Seu cargo pode consultar e imprimir, mas não registrar pagamentos nesta seção.</p>
      )}
      <fieldset disabled={protegido} className="flex flex-wrap gap-3">
        <label className="text-sm">
          Referência do cálculo
          <Input
            aria-label="Referência do cálculo"
            type="date"
            value={referencia}
            onChange={(e) => {
              setReferencia(e.target.value);
              setConferido(false);
            }}
          />
        </label>
        <label className="text-sm">
          Buscar colaborador
          <Input
            aria-label="Buscar colaborador nas provisões"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        </label>
      </fieldset>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {colaboradores
          .filter((c) => c.nome.toLocaleLowerCase().includes(busca.toLocaleLowerCase()))
          .map((c) => {
            let resumo = "Complete salário e admissão no cadastro.",
              decimo: number | null = null;
            try {
              const ps = periodosFerias(c, referencia, presencas, pagamentos);
              resumo = ps
                .map((p) => `${p.inicio} a ${p.fim}: ${p.saldo} dias · ${p.alerta}`)
                .join(" | ");
              decimo = calcularDecimo(c, referencia, "decimo_unico", presencas, pagamentos).liquido;
            } catch {
              /* cadastro incompleto */
            }
            const quitado = pagamentos.some(
              (p) => p.colaborador_id === c.id && p.tipo === "acerto" && !p.eh_historico,
            );
            return (
              <button
                key={c.id}
                type="button"
                disabled={protegido}
                aria-pressed={selecionado === c.id}
                onClick={() => selecionar(c)}
                className={`min-w-0 rounded-xl border p-4 text-left ${selecionado === c.id ? "border-primary bg-muted" : "bg-card"}`}
              >
                <strong className="block break-words">
                  {c.nome} {!c.ativo && "· Desligado"}
                </strong>
                <span className="block text-sm">
                  {quitado
                    ? "Acerto registrado"
                    : `Saldo estimado de 13º: ${!consulta.isSuccess || decimo === null ? "indisponível" : moeda(decimo)}`}
                </span>
                <span className="block text-xs text-muted-foreground break-words">
                  {consulta.isSuccess ? resumo : "Aguardando histórico confirmado"}
                </span>
              </button>
            );
          })}
      </div>
      {empresa && dadosFinanceirosDisponiveis && colaboradores.length === 0 && (
        <p>
          Nenhum colaborador com identificador disponível. Cadastre o colaborador na seção
          Colaboradores.
        </p>
      )}
      {colaborador && (
        <div className="rounded-xl border bg-card p-4 space-y-4">
          <h3 className="font-bold">
            {colaborador.nome} · {moeda(centavos(colaborador.salario))} · Admissão{" "}
            {colaborador.admissao || "não informada"}
          </h3>
          {encerrado && (
            <p role="alert">
              Acerto já registrado. Novos pagamentos calculados estão bloqueados para evitar
              duplicidade.
            </p>
          )}
          <fieldset disabled={protegido} className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              Tipo
              <select
                aria-label="Tipo de provisão"
                value={tipo}
                onChange={(e) => {
                  setTipo(e.target.value as TipoProvisao);
                  setConferido(false);
                }}
                className="block w-full h-10 border rounded bg-background"
              >
                {Object.entries(rotulos).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              Data do pagamento
              <Input
                aria-label="Data do pagamento da provisão"
                type="date"
                value={pagoEm}
                onChange={(e) => setPagoEm(e.target.value)}
              />
            </label>
            {tipo === "ferias" && (
              <>
                <label className="text-sm">
                  Período aquisitivo
                  <select
                    aria-label="Período aquisitivo"
                    value={periodo?.referencia ?? ""}
                    onChange={(e) => {
                      setPeriodoId(e.target.value);
                      const p = periodos.find((a) => a.referencia === e.target.value);
                      setDias(String(p?.saldo ?? 0));
                      setConferido(false);
                    }}
                    className="block w-full h-10 rounded border bg-background"
                  >
                    {periodos.map((p) => (
                      <option key={p.referencia} value={p.referencia}>
                        {p.inicio} a {p.fim} · {p.saldo} dias
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-sm">
                  Dias de direito utilizados (inclui abono)
                  <Input
                    aria-label="Dias de férias utilizados"
                    type="number"
                    min="1"
                    max="30"
                    value={dias}
                    onChange={(e) => {
                      setDias(e.target.value);
                      setConferido(false);
                    }}
                  />
                </label>
                <label className="flex gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={abono}
                    onChange={(e) => {
                      setAbono(e.target.checked);
                      setConferido(false);
                    }}
                  />
                  Abono pecuniário: vender 1/3 dos dias
                </label>
                {periodo && (
                  <p className="text-sm">
                    {periodo.faltas} faltas injustificadas · {periodo.direito} dias de direito ·{" "}
                    {periodo.pagos} dias já registrados · {periodo.alerta}
                  </p>
                )}
              </>
            )}
            {tipo === "acerto" && (
              <>
                <label className="text-sm">
                  Motivo do desligamento
                  <select
                    aria-label="Motivo do desligamento"
                    value={motivo}
                    onChange={(e) => {
                      setMotivo(e.target.value as MotivoAcerto);
                      setConferido(false);
                    }}
                    className="block w-full h-10 border rounded bg-background"
                  >
                    {Object.entries(motivos).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-sm">
                  Saldo FGTS do extrato (opcional, substitui estimativa)
                  <Input
                    aria-label="Saldo FGTS do extrato"
                    type="number"
                    min="0"
                    step="0.01"
                    value={fgts}
                    onChange={(e) => setFgts(e.target.value)}
                  />
                </label>
              </>
            )}
            <label className="flex gap-2 text-sm sm:col-span-2">
              <input
                type="checkbox"
                checked={historico}
                onChange={(e) => {
                  setHistorico(e.target.checked);
                  setConferido(false);
                }}
              />
              Lançamento de histórico anterior — já pago antes do sistema, sem novo desembolso
            </label>
            {historico && (
              <>
                <label className="text-sm">
                  Bruto já pago
                  <Input
                    aria-label="Bruto histórico"
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={brutoHistorico}
                    onChange={(e) => setBrutoHistorico(e.target.value)}
                  />
                </label>
                <label className="text-sm">
                  INSS já descontado
                  <Input
                    aria-label="INSS histórico"
                    type="number"
                    min="0"
                    step="0.01"
                    value={inssHistorico}
                    onChange={(e) => setInssHistorico(e.target.value)}
                  />
                </label>
              </>
            )}
            <label className="text-sm sm:col-span-2">
              Observações
              <Input
                aria-label="Observações da provisão"
                maxLength={2000}
                value={observacoes}
                onChange={(e) => setObservacoes(e.target.value)}
              />
            </label>
          </fieldset>
          {erroCalculo && <p role="alert">{erroCalculo}</p>}
          {calculo && (
            <div className="rounded-lg bg-muted p-4 space-y-2 text-sm">
              <h4 className="font-semibold">Demonstrativo estimado · {calculo.referencia}</h4>
              {calculo.itens.map((i, n) => (
                <div className="flex justify-between gap-3" key={n}>
                  <span>{i.nome}</span>
                  <span className="shrink-0">{moeda(i.centavos)}</span>
                </div>
              ))}
              <p>
                Bruto a registrar: {moeda(calculo.bruto)} · INSS:{" "}
                {calculo.inss === null ? "tabela indisponível" : moeda(calculo.inss)} ·{" "}
                <strong>
                  Líquido: {calculo.liquido === null ? "indisponível" : moeda(calculo.liquido)}
                </strong>
              </p>
              {estimativaFgts !== null && (
                <p>
                  FGTS estimado / informado: {moeda(estimativaFgts)} · Multa: {moeda(multa ?? 0)}{" "}
                  (fora do líquido)
                </p>
              )}
              {calculo.avisos.map((a, n) => (
                <p key={n} className="text-xs text-muted-foreground">
                  {a}
                </p>
              ))}
            </div>
          )}
          {!somenteConsulta && (
            <>
              <label className="flex gap-2 text-sm">
                <input
                  type="checkbox"
                  disabled={protegido}
                  checked={conferido}
                  onChange={(e) => setConferido(e.target.checked)}
                />
                Conferi valores, períodos e pagamentos anteriores com o contador.
              </label>
              <Button
                type="button"
                disabled={
                  mutacao.isPending ||
                  (!protegido &&
                    (!consulta.isSuccess ||
                      consulta.isFetching ||
                      !calculo ||
                      !conferido ||
                      !dadosFinanceirosDisponiveis ||
                      (encerrado && !historico)))
                }
                onClick={() => void registrar()}
              >
                {mutacao.isPending
                  ? "Aguardando confirmação…"
                  : protegido
                    ? "Tentar novamente a mesma operação"
                    : historico
                      ? "Registrar histórico anterior"
                      : "Registrar pagamento da provisão"}
              </Button>
            </>
          )}
          {protegido && mutacao.isError && (
            <p role="alert">
              A operação pode ter sido recebida. Os dados estão protegidos; repita o envio para
              obter a confirmação sem criar outro lançamento.
            </p>
          )}
        </div>
      )}
      <div className="space-y-2">
        <h3 className="font-semibold">Pagamentos e históricos confirmados</h3>
        {pagamentos
          .filter((p) => !selecionado || p.colaborador_id === selecionado)
          .map((p) => (
            <div
              key={p.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded border p-3 text-sm"
            >
              <span>
                {colaboradores.find((c) => c.id === p.colaborador_id)?.nome ?? "Colaborador"} ·{" "}
                {rotulos[p.tipo]} · {p.referencia_ano_ou_periodo} · {p.pago_em}{" "}
                {p.eh_historico && "· Histórico anterior"}
              </span>
              <strong>{moeda(centavos(Number(p.valor_liquido)))}</strong>
              <Button variant="outline" onClick={() => setRecibo(p)}>
                Ver recibo
              </Button>
            </div>
          ))}
      </div>
      {recibo && (
        <div className="rounded-xl border p-4 space-y-3" aria-label="Recibo de provisão">
          <div className="provisao-recibo">
            <h3 className="font-bold">
              Gestor Florestal —{" "}
              {recibo.eh_historico ? "Demonstrativo de histórico anterior" : "Recibo de pagamento"}
            </h3>
            <p>
              {nomeRecibo} · {rotulos[recibo.tipo]} · {recibo.referencia_ano_ou_periodo}
            </p>
            <p>
              Empresa: {empresa} · Data: {recibo.pago_em}
            </p>
            <DetalhesRecibo pagamento={recibo} />
            <p>
              Bruto: {moeda(centavos(Number(recibo.valor_bruto)))} · INSS:{" "}
              {moeda(centavos(Number(recibo.desconto_inss)))} · Líquido:{" "}
              {moeda(centavos(Number(recibo.valor_liquido)))}
            </p>
            {recibo.tipo === "ferias" && (
              <p>
                Dias de férias: {recibo.dias_ferias} · Abono:{" "}
                {recibo.abono_pecuniario ? "Sim" : "Não"}
              </p>
            )}
            {recibo.motivo_desligamento && (
              <p>
                Motivo:{" "}
                {motivos[recibo.motivo_desligamento as MotivoAcerto] ?? recibo.motivo_desligamento}
              </p>
            )}
            <p>
              Registrado por: {recibo.registrado_por} · Operação: {recibo.chave_idempotencia}
            </p>
            <p className="font-semibold">
              Conferência obrigatória pelo contador. Este demonstrativo não substitui os documentos
              legais da folha ou rescisão.
            </p>
            <p>Assinatura do colaborador: ______________________</p>
            <p>Assinatura da empresa: _________________________</p>
          </div>
          <Button variant="outline" onClick={() => window.print()}>
            Imprimir recibo / demonstrativo
          </Button>
          <Button variant="ghost" onClick={() => setRecibo(null)}>
            Fechar recibo
          </Button>
        </div>
      )}
      {recibo && (
        <style>{`@media print { body * { visibility: hidden; } .provisao-recibo, .provisao-recibo * { visibility: visible; } .provisao-recibo { position: absolute; left: 0; top: 0; width: 100%; color: black; background: white; font-size: 12pt; } }`}</style>
      )}
    </section>
  );
}
function DetalhesRecibo({ pagamento }: { pagamento: PagamentoProvisao }) {
  try {
    const dados: unknown = JSON.parse(pagamento.observacoes);
    if (typeof dados !== "object" || !dados) return <p>{pagamento.observacoes}</p>;
    const d = dados as Record<string, unknown>;
    return (
      <div className="space-y-1 text-sm">
        {typeof d["texto"] === "string" && <p>{d["texto"]}</p>}
        {typeof d["salario"] === "number" && (
          <p>
            Salário de referência: {moeda(centavos(d["salario"]))} · Admissão:{" "}
            {String(d["admissao"] ?? "")}
          </p>
        )}
        {Array.isArray(d["itens"]) &&
          d["itens"].map((i: unknown, n: number) => {
            if (!i || typeof i !== "object") return null;
            const a = i as Record<string, unknown>;
            return typeof a["centavos"] === "number" ? (
              <p key={n}>
                {String(a["nome"])}: {moeda(a["centavos"])}
              </p>
            ) : null;
          })}
        {typeof d["abatido"] === "number" && (
          <p>Valores anteriores abatidos: {moeda(d["abatido"])}</p>
        )}
        {typeof d["fgts"] === "number" && (
          <p>
            FGTS de referência: {moeda(d["fgts"])} · Multa:{" "}
            {typeof d["multa"] === "number" ? moeda(d["multa"]) : "—"} (fora do líquido)
          </p>
        )}
      </div>
    );
  } catch {
    return <p>{pagamento.observacoes}</p>;
  }
}
