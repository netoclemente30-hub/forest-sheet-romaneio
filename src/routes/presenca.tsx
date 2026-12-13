import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { getEmpresaAtiva } from "@/lib/empresa";
import { pode } from "@/lib/funcoes";
import { guardarPresencaLocal, listarPresencasLocais, type PresencaLocal, type PresencaStatus } from "@/lib/campo-local";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/presenca")({
  staticData: { sitemap: false },
  component: PresencaPage,
});

const STATUS: { valor: PresencaStatus; label: string }[] = [
  { valor: "presente", label: "Presente" },
  { valor: "meio_dia", label: "Meio Dia" },
  { valor: "falta_dia_todo", label: "Falta Dia Todo" },
  { valor: "falta_justificada", label: "Falta Justificada" },
];
const hojeLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

function PresencaPage() {
  const { session, empresaId, papel } = useAuth();
  const empresa = getEmpresaAtiva() ?? empresaId;
  const usuario = session?.user.id ?? "";
  const podeRegistrar = pode(papel, "serraria_operar");
  const [data, setData] = useState(hojeLocal);
  const [turno, setTurno] = useState<"08h" | "14h">(new Date().getHours() < 12 ? "08h" : "14h");
  const [funcionario, setFuncionario] = useState("");
  const [status, setStatus] = useState<PresencaStatus>("presente");
  const [justificativa, setJustificativa] = useState("");
  const [registros, setRegistros] = useState<PresencaLocal[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [online, setOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine);

  const atualizar = useCallback(async () => {
    if (!empresa || !usuario) { setRegistros([]); return; }
    let locais = await listarPresencasLocais(empresa, usuario);
    if (navigator.onLine) {
      try {
        const tabela = supabase.from("presencas_diarias" as never) as unknown as {
          select: (fields: string) => { eq: (column: string, value: string) => { order: (column: string, options: { ascending: boolean }) => { limit: (n: number) => Promise<{ data: Record<string, unknown>[] | null; error: { message: string } | null }> } } };
        };
        const { data: nuvem, error } = await tabela.select("id,empresa_id,registrado_por,funcionario,data,turno,status,justificativa,criado_em")
          .eq("empresa_id", empresa).order("data", { ascending: false }).limit(400);
        if (!error && nuvem) {
          for (const row of nuvem) {
            const remote: PresencaLocal = {
              id: String(row.id), empresaId: String(row.empresa_id), funcionarioId: String(row.registrado_por),
              funcionarioNome: String(row.funcionario), data: String(row.data), turno: row.turno as "08h" | "14h",
              status: row.status as PresencaStatus, justificativa: row.justificativa == null ? null : String(row.justificativa),
              criadoEm: String(row.criado_em), sincronizadaEm: String(row.criado_em),
            };
            await guardarPresencaLocal(remote);
          }
          locais = await listarPresencasLocais(empresa, usuario);
        }
      } catch { /* mantém a chamada local disponível enquanto a nuvem está indisponível */ }
    }
    setRegistros(locais);
  }, [empresa, usuario]);

  const sincronizar = useCallback(async () => {
    if (!empresa || !usuario || !navigator.onLine) return;
    const pendentes = (await listarPresencasLocais(empresa, usuario)).filter((p) => !p.sincronizadaEm);
    for (const p of pendentes) {
      const tabela = supabase.from("presencas_diarias" as never) as unknown as {
        upsert: (row: Record<string, unknown>, options: { onConflict: string }) => Promise<{ error: { message: string } | null }>;
      };
      const { error } = await tabela.upsert({
        id: p.id, empresa_id: p.empresaId, registrado_por: p.funcionarioId, funcionario: p.funcionarioNome,
        data: p.data, turno: p.turno, status: p.status, justificativa: p.justificativa,
      }, { onConflict: "empresa_id,funcionario,data,turno" });
      if (error) throw new Error(error.message);
      await guardarPresencaLocal({ ...p, sincronizadaEm: new Date().toISOString() });
    }
    await atualizar();
  }, [empresa, usuario, atualizar]);

  useEffect(() => {
    void atualizar().then(() => sincronizar().catch(() => toast.warning("Presenças locais aguardam sincronização.")));
  }, [atualizar, sincronizar]);
  useEffect(() => {
    const mudou = () => { setOnline(navigator.onLine); if (navigator.onLine) void sincronizar().catch(() => toast.error("Presença salva no aparelho; sincronização pendente.")); };
    window.addEventListener("online", mudou); window.addEventListener("offline", mudou);
    return () => { window.removeEventListener("online", mudou); window.removeEventListener("offline", mudou); };
  }, [sincronizar]);

  const doDia = useMemo(() => registros.filter((p) => p.data === data), [registros, data]);
  async function registrar() {
    if (!empresa || !usuario || !podeRegistrar || salvando || funcionario.trim().length < 2) { if (funcionario.trim().length < 2) toast.error("Informe o nome do funcionário."); return; }
    if (status === "falta_justificada" && !justificativa.trim()) { toast.error("Informe a justificativa da falta."); return; }
    setSalvando(true);
    try {
      const nomeFuncionario = funcionario.trim();
      const anterior = registros.find((p) => p.data === data && p.turno === turno && p.funcionarioNome.toLocaleLowerCase("pt-BR") === nomeFuncionario.toLocaleLowerCase("pt-BR"));
      const registro: PresencaLocal = {
        id: anterior?.id ?? crypto.randomUUID(), empresaId: empresa, funcionarioId: usuario, funcionarioNome: nomeFuncionario,
        data, turno, status, justificativa: status === "falta_justificada" ? justificativa.trim() : null,
        criadoEm: anterior?.criadoEm ?? new Date().toISOString(), sincronizadaEm: null,
      };
      await guardarPresencaLocal(registro);
      await atualizar();
      if (navigator.onLine) {
        try { await sincronizar(); toast.success("Presença registrada e sincronizada."); }
        catch { toast.warning("Presença salva offline; será sincronizada quando houver conexão."); }
      } else toast.success("Presença salva neste aparelho; sincronização pendente.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível salvar a presença."); }
    finally { setSalvando(false); }
  }

  if (!podeRegistrar) return <main className="mx-auto max-w-xl p-4"><h1 className="text-2xl font-bold">Presença diária</h1><p role="alert" className="mt-4 rounded border p-3">Esta tela é exclusiva do Gerente de pátio.</p></main>;

  return <main className="mx-auto min-h-screen max-w-xl space-y-5 p-4 pb-24">
    <header><h1 className="text-2xl font-bold">Presença diária</h1><p className="text-sm text-muted-foreground">Registro dos turnos das 08h e 14h · {online ? "online" : "offline"}</p></header>
    {!empresa && <p role="alert" className="rounded border p-3 text-sm">Empresa ativa indisponível neste aparelho.</p>}
    <section className="space-y-4 rounded-xl border bg-card p-4">
      <label className="block text-sm font-medium">Data<input type="date" value={data} onChange={(e) => setData(e.target.value)} className="mt-1 h-12 w-full rounded-md border bg-background px-3" /></label>
      <label className="block text-sm font-medium">Funcionário<input value={funcionario} onChange={(e) => setFuncionario(e.target.value)} maxLength={120} placeholder="Nome do funcionário" className="mt-1 h-12 w-full rounded-md border bg-background px-3" /></label>
      <fieldset><legend className="text-sm font-medium">Chamada</legend><div className="mt-2 grid grid-cols-2 gap-2">{(["08h", "14h"] as const).map((h) => <Button key={h} type="button" variant={turno === h ? "default" : "outline"} className="h-12" aria-pressed={turno === h} onClick={() => setTurno(h)}>{h}</Button>)}</div></fieldset>
      <fieldset><legend className="text-sm font-medium">Situação</legend><div className="mt-2 grid gap-2">{STATUS.map((s) => <Button key={s.valor} type="button" variant={status === s.valor ? "default" : "outline"} className="h-12 justify-start" aria-pressed={status === s.valor} onClick={() => setStatus(s.valor)}>{s.label}</Button>)}</div></fieldset>
      {status === "falta_justificada" && <label className="block text-sm font-medium">Justificativa<textarea value={justificativa} onChange={(e) => setJustificativa(e.target.value)} maxLength={500} required className="mt-1 min-h-24 w-full rounded-md border bg-background p-3" /></label>}
      <Button type="button" className="h-12 w-full" disabled={!empresa || salvando} onClick={() => void registrar()}>{salvando ? "Salvando…" : `Registrar ${turno}`}</Button>
    </section>
    <section aria-label="Registros do dia" className="rounded-xl border bg-card p-4"><h2 className="font-semibold">Chamada de {data}</h2><div className="mt-2 divide-y">{(["08h", "14h"] as const).map((h) => <div key={h} className="py-3"><h3 className="font-medium">{h}</h3>{doDia.filter((p) => p.turno === h).length ? doDia.filter((p) => p.turno === h).map((p) => <div key={p.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm"><span>{p.funcionarioNome}</span><span>{STATUS.find((s) => s.valor === p.status)?.label}{p.justificativa ? ` · ${p.justificativa}` : ""}</span><span className="text-muted-foreground">{p.sincronizadaEm ? "sincronizada" : "somente neste aparelho"}</span></div>) : <p className="py-2 text-sm text-muted-foreground">Nenhuma presença registrada</p>}</div>)}</div></section>
  </main>;
}
