import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { fila, assinarFila } from "@/lib/offline/fila";
import { sincronizar } from "@/lib/offline/sync";
import { lerCache, guardarCopiaOffline } from "@/lib/offline/cache";
import { capturarLog } from "@/lib/registro";
import {
  resumoPagamentos,
  type PagamentoConfirmado,
  type TipoPagamentoFolha,
} from "@/lib/pagamento-folha";

const moeda = (centavos: number) =>
  (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
type Props = {
  empresa: string;
  usuario: string;
  fechamento: string;
  colaborador: string;
  competencia: string;
  liquido: number;
  bloqueado: boolean;
  somenteConsulta?: boolean;
  podeRegistrar?: boolean;
  aoConfirmarHistorico?: (confirmado: boolean) => void;
};
export function PagamentosFolha({
  empresa,
  usuario,
  fechamento,
  colaborador,
  competencia,
  liquido,
  bloqueado,
  somenteConsulta = false,
  podeRegistrar = true,
  aoConfirmarHistorico,
}: Props) {
  const [pagamentos, setPagamentos] = useState<PagamentoConfirmado[]>([]);
  const [pendentes, setPendentes] = useState<
    { id: string; valor: number; erro: string | undefined }[]
  >([]);
  const [aviso, setAviso] = useState("Carregando pagamentos...");
  const [tipo, setTipo] = useState<TipoPagamentoFolha>("parcial");
  const [valor, setValor] = useState("");
  const [forma, setForma] = useState("");
  const [observacao, setObservacao] = useState("");
  const [data, setData] = useState(() => new Date().toISOString().slice(0, 10));
  const [ocupado, setOcupado] = useState(false);
  const trava = useRef(false);
  const sequencia = useRef(0);
  const [conferido, setConferido] = useState(false);
  const [conhecido, setConhecido] = useState(false);
  const cache = `folha-pagamentos:${fechamento}`;
  const atualizar = useCallback(async () => {
    const versao = ++sequencia.current;
    const itens = await fila().listar();
    if (versao !== sequencia.current) return;
    setPendentes(
      itens
        .filter(
          (i) =>
            i.op.tipo === "folha_pagamento" &&
            i.op.empresa_id === empresa &&
            i.op.pagamento.fechamento_id === fechamento,
        )
        .map((i) => ({
          id: i.id,
          valor: i.op.tipo === "folha_pagamento" ? i.op.pagamento.valor_centavos : 0,
          erro: i.erro,
        })),
    );
    if (!navigator.onLine) {
      const local = await lerCache<PagamentoConfirmado>(cache, empresa);
      if (versao !== sequencia.current) return;
      setPagamentos(local ?? []);
      setConhecido(local !== null);
      setAviso(
        local === null
          ? "Histórico indisponível offline; o servidor conferirá o saldo ao sincronizar."
          : "Cópia offline: o saldo pode estar desatualizado; a confirmação depende do servidor.",
      );
      return;
    }
    try {
      const linhas: PagamentoConfirmado[] = [];
      for (let inicio = 0; ; inicio += 500) {
        const { data: pagina, error } = await supabase
          .from("folha_pagamentos" as "financeiro_lancamentos")
          .select(
            "operacao_id,empresa_id,fechamento_id,colaborador_id,competencia,tipo,valor,data_pagamento,forma,observacao,criado_em",
          )
          .eq("empresa_id", empresa)
          .eq("fechamento_id" as "id", fechamento)
          .order("criado_em", { ascending: true })
          .range(inicio, inicio + 499);
        if (error) throw new Error(error.message);
        const itensPagina = (pagina ?? []) as unknown as PagamentoConfirmado[];
        linhas.push(...itensPagina);
        if (itensPagina.length < 500) break;
      }
      if (versao !== sequencia.current) return;
      await guardarCopiaOffline(cache, linhas, empresa, usuario);
      if (versao !== sequencia.current) return;
      setPagamentos(linhas);
      setConhecido(true);
      setAviso("Pagamentos confirmados na nuvem.");
    } catch (e) {
      if (versao !== sequencia.current) return;
      setConhecido(false);
      setPagamentos([]);
      setAviso(
        e instanceof Error ? `Histórico indisponível: ${e.message}` : "Histórico indisponível.",
      );
    }
  }, [empresa, usuario, fechamento, cache]);
  useEffect(() => {
    void atualizar().catch(() => setAviso("Não foi possível acessar a fila offline."));
    return assinarFila(() => {
      void atualizar().catch(() => setAviso("Não foi possível acessar a fila offline."));
    });
  }, [atualizar]);
  let resumo: ReturnType<typeof resumoPagamentos> | null = null;
  try {
    if (conhecido) resumo = resumoPagamentos(Math.round(liquido * 100), pagamentos);
  } catch {
    /* histórico inválido impede novos lançamentos */
  }
  const resumoValido = resumo !== null;
  useEffect(() => {
    aoConfirmarHistorico?.(
      conhecido &&
        resumoValido &&
        pendentes.length === 0 &&
        aviso === "Pagamentos confirmados na nuvem.",
    );
    return () => aoConfirmarHistorico?.(false);
  }, [aoConfirmarHistorico, conhecido, resumoValido, pendentes.length, aviso]);
  async function registrar() {
    if (trava.current) return;
    trava.current = true;
    setOcupado(true);
    try {
      const centavos = Math.round(Number(valor) * 100);
      if (!Number.isSafeInteger(centavos) || centavos <= 0 || !data || !forma.trim())
        throw new Error("Informe data, valor positivo e forma de pagamento.");
      if (!conferido)
        throw new Error("Confirme que os descontos não incluem os pagamentos já lançados.");
      if (!podeRegistrar) throw new Error("Seu cargo não pode registrar pagamentos.");
      if (centavos > Math.round(liquido * 100))
        throw new Error("O pagamento supera o líquido da competência.");
      if (bloqueado || resumo?.status === "quitado")
        throw new Error("Esta competência já está quitada.");
      if (pendentes.length)
        throw new Error(
          "Aguarde a confirmação ou resolva o erro do pagamento pendente antes de lançar outro.",
        );
      if (conhecido && (!resumo || centavos > resumo.saldoCentavos))
        throw new Error("O pagamento supera o saldo ou o histórico precisa de conferência.");
      if (tipo === "quitacao" && resumo && centavos !== resumo.saldoCentavos)
        throw new Error("A quitação deve ser igual ao saldo restante.");
      const log = await capturarLog(
        "Pagamento de folha",
        "Pagamento individual aguardando confirmação",
      );
      await fila().enfileirar({
        tipo: "folha_pagamento",
        empresa_id: empresa,
        log,
        pagamento: {
          operacao_id: log.operacao_id ?? crypto.randomUUID(),
          fechamento_id: fechamento,
          colaborador_id: colaborador,
          competencia: `${competencia}-01`,
          tipo,
          valor_centavos: centavos,
          data_pagamento: data,
          forma: forma.trim(),
          observacao: observacao.trim(),
        },
      });
      setValor("");
      setObservacao("");
      setConferido(false);
      toast.success("Pagamento salvo no aparelho; aguarda confirmação do servidor.");
      await atualizar();
      void sincronizar(fila())
        .then(atualizar)
        .catch(() => {});
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao registrar pagamento.");
    } finally {
      trava.current = false;
      setOcupado(false);
    }
  }
  return (
    <section
      className="space-y-3 rounded border p-3 text-sm"
      aria-label="Pagamentos por competência"
    >
      <h3 className="font-semibold">Pagamentos da competência {competencia}</h3>
      <p role="status">{aviso}</p>
      {pagamentos.map((p) => (
        <div key={p.operacao_id} className="flex justify-between gap-2">
          <span>
            {p.data_pagamento} · {p.tipo} · {p.forma}
          </span>
          <strong>{moeda(Math.round(Number(p.valor) * 100))}</strong>
        </div>
      ))}
      {bloqueado && (
        <p>
          Registro anterior marcado como pago; o saldo e as parcelas históricas não foram
          confirmados.
        </p>
      )}
      {resumo && !bloqueado && (
        <p>
          Pago: <strong>{moeda(resumo.pagoCentavos)}</strong> · Saldo:{" "}
          <strong>{moeda(resumo.saldoCentavos)}</strong> · {resumo.status}
        </p>
      )}
      {pendentes.map((p) => (
        <p key={p.id} role="alert">
          {p.erro ? `Erro de sincronização: ${p.erro}` : "Aguardando confirmação"} ·{" "}
          {moeda(p.valor)}. Não incluído no total pago.
        </p>
      ))}
      {!somenteConsulta && podeRegistrar && (
        <div className="space-y-2 no-print">
          <select
            aria-label="Tipo de pagamento"
            value={tipo}
            onChange={(e) => setTipo(e.target.value as TipoPagamentoFolha)}
            className="h-10 w-full rounded border bg-background"
          >
            <option value="quinzena">Quinzena</option>
            <option value="adiantamento">Adiantamento / vale</option>
            <option value="parcial">Pagamento parcial</option>
            <option value="quitacao">Quitação final</option>
          </select>
          <Input
            aria-label="Valor do pagamento"
            type="number"
            min="0.01"
            step="0.01"
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            placeholder="Valor em reais"
          />
          <Input
            aria-label="Data do pagamento"
            type="date"
            value={data}
            onChange={(e) => setData(e.target.value)}
          />
          <Input
            aria-label="Forma de pagamento"
            value={forma}
            onChange={(e) => setForma(e.target.value)}
            placeholder="Forma de pagamento"
            maxLength={100}
          />
          <Input
            aria-label="Observação do pagamento"
            value={observacao}
            onChange={(e) => setObservacao(e.target.value)}
            placeholder="Observação (opcional)"
            maxLength={500}
          />
          <label className="flex gap-2">
            <input
              type="checkbox"
              checked={conferido}
              onChange={(e) => setConferido(e.target.checked)}
            />{" "}
            Confirmei que os descontos da folha não incluem este pagamento ou adiantamento.
          </label>
          <Button type="button" disabled={ocupado || bloqueado} onClick={() => void registrar()}>
            Registrar pagamento
          </Button>
        </div>
      )}
    </section>
  );
}
