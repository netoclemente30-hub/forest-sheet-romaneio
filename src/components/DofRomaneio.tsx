import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFilaOffline } from "@/hooks/useFilaOffline";
import { fila } from "@/lib/offline/fila";
import { sincronizar } from "@/lib/offline/sync";
import { capturarLog } from "@/lib/registro";
import { consultarDofs, consultarHistoricoDof } from "@/lib/dof-romaneio-data";
import { pendenciaDof, projetarDofs } from "@/lib/dof-romaneio";
import { sessaoDoAparelho } from "@/lib/offline/sessao";
import { getEmpresaAtiva, lerEmpresaSalva } from "@/lib/empresa";

export function DofRomaneio({ empresa, id, autorizada, podeEditar }: { empresa: string; id: string; autorizada: boolean; podeEditar: boolean }) {
  const qc = useQueryClient();
  const pendentes = useFilaOffline();
  const [numero, setNumero] = useState("");
  const [busy, setBusy] = useState(false);
  const dofs = useQuery({ queryKey: ["dofs", empresa], queryFn: () => consultarDofs(empresa), networkMode: "always" });
  const historico = useQuery({ queryKey: ["dof-historico", empresa, id], queryFn: () => consultarHistoricoDof(empresa, id), networkMode: "always", enabled: !!dofs.data?.disponivel });
  const atual = projetarDofs(dofs.data?.dados ?? [], pendentes.itens, empresa).find(d => d.romaneio_id === id);
  async function salvar() {
    const valor = numero.trim();
    if (!valor || valor.length > 100 || busy || !dofs.data?.disponivel || atual?.pendente) return;
    setBusy(true);
    try {
      const sessao = await sessaoDoAparelho();
      if (!sessao || (getEmpresaAtiva() ?? lerEmpresaSalva(sessao.user.id)) !== empresa) throw new Error("Conta ou empresa alterada; abra o romaneio novamente.");
      const log = await capturarLog("DOF informado", `Romaneio ${id}`);
      const novaSessao = await sessaoDoAparelho();
      if (novaSessao?.user.id !== sessao.user.id || (getEmpresaAtiva() ?? lerEmpresaSalva(sessao.user.id)) !== empresa) throw new Error("Conta ou empresa alterada; DOF não salvo.");
      if ((await fila().listar()).some(i => i.op.tipo === "dof_romaneio" && i.op.empresa_id === empresa && i.op.romaneio_id === id)) throw new Error("Já existe um DOF pendente para esta carga. Sincronize antes de corrigir.");
      await fila().enfileirar({ tipo: "dof_romaneio", empresa_id: empresa, romaneio_id: id, numero: valor, anterior: atual?.numero ?? null, operacao: crypto.randomUUID(), log });
      setNumero(""); toast.success("DOF guardado neste aparelho; aguardando sincronização.");
      void sincronizar(fila()).then(() => Promise.all([qc.invalidateQueries({queryKey:["dofs", empresa]}), qc.invalidateQueries({queryKey:["dof-historico", empresa, id]})])).catch(() => {});
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível guardar o DOF."); }
    finally { setBusy(false); }
  }
  return <section className="rounded-xl border bg-card p-3 space-y-2" aria-label="DOF do romaneio">
    <h2 className="font-semibold">DOF informado manualmente</h2>
    {dofs.isLoading || pendentes.carregando ? <p>Consultando DOF…</p>
      : dofs.isError || pendentes.erro || !dofs.data?.disponivel ? <p role="alert" className="text-sm text-destructive">DOF indisponível. Verifique a conexão e a configuração do banco; nenhum dado foi alterado.</p>
      : <>
        {atual ? <p className="text-sm">Número: <strong>{atual.numero}</strong>{atual.pendente && " · pendente de sincronização"}{atual.erro && <span role="alert" className="text-destructive"> · Erro: {atual.erro}</span>}</p>
          : pendenciaDof(autorizada, atual) ? <p role="status" className="font-semibold text-amber-600">Pendente: informar número do DOF</p> : <p className="text-sm text-muted-foreground">DOF não informado nesta carga.</p>}
        {podeEditar && <div className="flex flex-wrap gap-2"><Input aria-label="Número do DOF" maxLength={100} value={numero} onChange={e => setNumero(e.target.value)} placeholder={atual ? "Corrigir número do DOF" : "Número do DOF"} /><Button disabled={!numero.trim() || busy || !!atual?.pendente} onClick={() => void salvar()}>Salvar DOF</Button></div>}
        {atual?.pendente && <p className="text-xs text-muted-foreground">Aguarde a confirmação antes de corrigir novamente. Erros ficam na fila de sincronização.</p>}
        <details><summary className="cursor-pointer text-sm">Histórico de alterações</summary>{historico.isError ? <p role="alert">Histórico indisponível.</p> : (historico.data ?? []).length ? <ul className="text-sm">{historico.data?.map(h => <li key={h.operacao_id}>{new Date(h.alterado_em).toLocaleString("pt-BR")} · {h.usuario_id} · {h.anterior ?? "sem número"} → {h.novo}</li>)}</ul> : <p className="text-sm text-muted-foreground">Nenhuma alteração confirmada disponível.</p>}</details>
      </>}
    <p className="text-xs text-muted-foreground">Número digitado pelo usuário. O aplicativo não emite nem transmite o DOF.</p>
  </section>;
}
