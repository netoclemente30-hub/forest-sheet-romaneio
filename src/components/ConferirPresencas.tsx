import { useMemo, useState } from "react";
import {
  listarHistoricoPresencaLocal,
  type HistoricoPresencaLocal,
  type PresencaLocal,
  type PresencaStatus,
} from "@/lib/campo-local";
import { Button } from "@/components/ui/button";

const labels: Record<PresencaStatus, string> = {
  presente: "Presente",
  meio_dia: "Meio dia",
  falta_dia_todo: "Falta dia todo",
  falta_justificada: "Falta justificada",
};
type Props = { registros: PresencaLocal[]; editar: (p: PresencaLocal) => void };

/** Consulta os dados já carregados para a empresa ativa, inclusive offline. */
export function ConferirPresencas({ registros, editar }: Props) {
  const [historico, setHistorico] = useState<HistoricoPresencaLocal[] | null>(null);
  const [erroHistorico, setErroHistorico] = useState("");
  async function abrirHistorico(p: PresencaLocal) {
    try {
      setErroHistorico("");
      setHistorico(await listarHistoricoPresencaLocal(p.empresaId, p.id));
    } catch {
      setHistorico(null);
      setErroHistorico("Não foi possível consultar o histórico deste aparelho.");
    }
  }
  const [inicio, setInicio] = useState("");
  const [fim, setFim] = useState("");
  const [nome, setNome] = useState("");
  const [status, setStatus] = useState("");
  const [responsavel, setResponsavel] = useState("");
  const [sincronizacao, setSincronizacao] = useState("");
  const filtrados = useMemo(
    () =>
      registros.filter(
        (p) =>
          (!inicio || p.data >= inicio) &&
          (!fim || p.data <= fim) &&
          (!nome ||
            p.funcionarioNome
              .toLocaleLowerCase("pt-BR")
              .includes(nome.trim().toLocaleLowerCase("pt-BR"))) &&
          (!status || p.status === status) &&
          (!responsavel || p.funcionarioId === responsavel) &&
          (!sincronizacao || (sincronizacao === "sincronizada") === Boolean(p.sincronizadaEm)),
      ),
    [registros, inicio, fim, nome, status, responsavel, sincronizacao],
  );
  const usuarios = [...new Set(registros.map((p) => p.funcionarioId).filter(Boolean))].sort();
  function limpar() {
    setInicio("");
    setFim("");
    setNome("");
    setStatus("");
    setResponsavel("");
    setSincronizacao("");
  }
  return (
    <section aria-label="Conferir presenças" className="space-y-3 rounded-xl border bg-card p-4">
      <h2 className="font-semibold">Conferir Presenças</h2>
      <p className="text-xs text-muted-foreground">
        Dados da empresa ativa disponíveis neste aparelho e na última consulta. Pendências de outros
        aparelhos não aparecem até serem sincronizadas.
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-sm">
          Colaborador
          <input
            className="mt-1 h-10 w-full rounded-md border bg-background px-2"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
          />
        </label>
        <label className="text-sm">
          Situação
          <select
            className="mt-1 h-10 w-full rounded-md border bg-background px-2"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">Todas</option>
            {Object.entries(labels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Data inicial
          <input
            type="date"
            className="mt-1 h-10 w-full rounded-md border bg-background px-2"
            value={inicio}
            onChange={(e) => setInicio(e.target.value)}
          />
        </label>
        <label className="text-sm">
          Data final
          <input
            type="date"
            className="mt-1 h-10 w-full rounded-md border bg-background px-2"
            value={fim}
            onChange={(e) => setFim(e.target.value)}
          />
        </label>
        <label className="text-sm">
          Responsável
          <select
            className="mt-1 h-10 w-full rounded-md border bg-background px-2"
            value={responsavel}
            onChange={(e) => setResponsavel(e.target.value)}
          >
            <option value="">Todos</option>
            {usuarios.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Sincronização
          <select
            className="mt-1 h-10 w-full rounded-md border bg-background px-2"
            value={sincronizacao}
            onChange={(e) => setSincronizacao(e.target.value)}
          >
            <option value="">Todas</option>
            <option value="pendente">Pendente</option>
            <option value="sincronizada">Sincronizada</option>
          </select>
        </label>
      </div>
      {inicio && fim && inicio > fim && (
        <p role="alert" className="text-sm text-destructive">
          A data inicial deve ser anterior à data final.
        </p>
      )}
      <Button type="button" variant="outline" onClick={limpar}>
        Limpar filtros
      </Button>
      <p className="text-sm">{filtrados.length} apontamento(s)</p>
      {erroHistorico && <p role="alert">{erroHistorico}</p>}
      {historico && (
        <div className="rounded border p-3 text-sm">
          <p className="font-medium">Histórico deste aparelho</p>
          <p className="text-xs text-muted-foreground">
            Não inclui alterações feitas em outros aparelhos e não substitui a auditoria do
            servidor.
          </p>
          {historico.length === 0 ? (
            <p>Nenhuma alteração local disponível.</p>
          ) : (
            historico.map((h) => (
              <p key={h.id} className="break-all py-1">
                {h.registradoEm} · {h.usuarioId} · {h.anterior ? labels[h.anterior.status] : "Novo"}{" "}
                → {labels[h.novo.status]}
              </p>
            ))
          )}
          <Button type="button" variant="ghost" onClick={() => setHistorico(null)}>
            Fechar histórico
          </Button>
        </div>
      )}
      <div className="divide-y">
        {filtrados.map((p) => (
          <div key={p.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
            <div className="min-w-0 flex-1">
              <p className="font-medium">
                {p.funcionarioNome} · {p.data} · {p.turno}
              </p>
              <p>
                {labels[p.status]}
                {p.justificativa ? ` · ${p.justificativa}` : ""}
              </p>
              <p className="break-all text-xs text-muted-foreground">
                Responsável: {p.funcionarioId} ·{" "}
                {p.sincronizadaEm ? "Sincronizada" : "Sincronização pendente"}
              </p>
            </div>
            <Button type="button" size="sm" variant="ghost" onClick={() => void abrirHistorico(p)}>
              Histórico local
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => editar(p)}>
              Editar
            </Button>
          </div>
        ))}
      </div>
    </section>
  );
}
