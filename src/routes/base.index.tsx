import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { arvoresQuery, autexQuery, torasQuery, type Arvore } from "@/lib/data";
import { fmtM3 } from "@/lib/volume";
import { chaveArvore } from "@/lib/import-base";
import { filtrarArvoresAutex } from "@/lib/arvores-exploraveis";
import { categoriaBase, filtrarBase, resumoBase } from "@/lib/filtros-base";
import { FiltroBase } from "@/components/FiltroBase";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Pencil, Trash2, FileUp, Map as MapIcon, ChevronRight } from "lucide-react";
import { fila } from '@/lib/offline/fila';
import { capturarLog } from '@/lib/registro';
import { guardarRascunho } from '@/lib/offline/rascunho';
import { useTorasVirtuais } from "@/hooks/useTorasVirtuais";
import { getEmpresaAtiva } from "@/lib/empresa";
import { exportarPdfBase } from "@/lib/relatorio-base";
import { salvarArquivo, type ArquivoGerado } from "@/lib/arquivo";

export const Route = createFileRoute("/base/")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Base — Manejo Florestal" },
      { name: "description", content: "Ficha de campo do inventário florestal: árvores, CAP, DAP, altura e volume." },
      { property: "og:title", content: "Base — Manejo Florestal" },
      { property: "og:description", content: "Ficha de campo do inventário florestal." },
    ],
  }),
  component: BasePage,
});

type Filtro = "todas" | "exploradas" | "nao" | "encerradas";

function BasePage() {
  const arvores = useQuery(arvoresQuery);
  const toras = useQuery(torasQuery);
  const autex = useQuery(autexQuery);
  const { isAdmin: adminEmpresa, isSuperAdmin, empresaId, papel } = useAuth();
  const isAdmin = adminEmpresa || isSuperAdmin || papel === "romaneador";
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [pdfBase, setPdfBase] = useState<ArquivoGerado | null>(null);
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const [especiesSelecionadas, setEspeciesSelecionadas] = useState<string[]>([]);
  const [categoriasSelecionadas, setCategoriasSelecionadas] = useState<string[]>([]);
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [lim, setLim] = useState(100);
  const [verManejos, setVerManejos] = useState(false);
  const [busyAutex, setBusyAutex] = useState("");
  const [editando, setEditando] = useState<Arvore | null>(null);
  const [form, setForm] = useState({ numero: "", nome_vulgar: "", nome_cientifico: "", cap: "", dap: "", altura: "", volume: "", categoria: "", picada: "", autex: "" });
  const [busyArvore, setBusyArvore] = useState(false);
  const consultaVirtuais = useTorasVirtuais(getEmpresaAtiva() ?? empresaId);
  const virtuais = consultaVirtuais.toras;

  const volumesVirtuais = useMemo(() => {
    const volumes = new Map<string, number>();
    for (const t of virtuais) {
      const chave = JSON.stringify([t.empresaId, t.autex, t.arvore]);
      if (Number.isFinite(t.volumeProjetado) && t.volumeProjetado > 0) volumes.set(chave, (volumes.get(chave) ?? 0) + t.volumeProjetado);
    }
    return volumes;
  }, [virtuais]);

  function abrirEdicao(a: Arvore) {
    if (!isAdmin) return;
    setForm({
      numero: String(a.numero), nome_vulgar: a.nome_vulgar, nome_cientifico: a.nome_cientifico ?? "",
      cap: a.cap != null ? String(a.cap) : "", dap: a.dap != null ? Number(a.dap).toFixed(1) : "",
      altura: a.altura != null ? String(a.altura) : "", volume: a.volume != null ? Number(a.volume).toFixed(4) : "",
      categoria: a.categoria ?? "", picada: a.picada ?? "", autex: a.autex,
    });
    setEditando(a);
  }

  const num = (s: string) => { const n = Number(s.replace(",", ".")); return s.trim() && !isNaN(n) ? n : null; };

  async function salvarEdicao() {
    if (!isAdmin) return;
    if (!editando) return;
    if (!editando.empresa_id) { toast.error('A árvore não tem empresa identificada'); return; }
    const numero = parseInt(form.numero, 10);
    if (!numero || !form.nome_vulgar.trim()) { toast.error("Número e espécie são obrigatórios"); return; }
    setBusyArvore(true);
    try {
      await fila().enfileirar({ tipo: 'campo_update', tabela: 'arvores', chave: 'id', alvo: editando.id, empresa_id: editando.empresa_id, dados: {
      numero, nome_vulgar: form.nome_vulgar.trim(), nome_cientifico: form.nome_cientifico.trim() || null,
      cap: num(form.cap), dap: num(form.dap), altura: num(form.altura), volume: num(form.volume),
      categoria: form.categoria.trim() || null, picada: form.picada.trim() || null, autex: form.autex.trim(),
      }, log: await capturarLog('Árvore editada', `Árvore ${editando.numero}`) });
    await qc.invalidateQueries({ queryKey: ["arvores"] });
    setEditando(null);
    toast.success('Alteração da árvore guardada — aguarda confirmação na nuvem');
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Não foi possível guardar a edição'); }
    finally { setBusyArvore(false); }
  }

  async function excluirArvore(a: Arvore) {
    if (!isAdmin) return;
    if (!a.empresa_id) { toast.error('A árvore não tem empresa identificada'); return; }
    if (volExpl.has(chaveArvore(a.numero, a.autex))) {
      toast.error("Essa árvore já tem toras lançadas e não pode ser excluída. Se o manejo acabou, use Encerrar no manejo.");
      return;
    }
    if (!window.confirm(`Excluir a árvore ${a.numero} (${a.nome_vulgar})? Essa ação não pode ser desfeita.`)) return;
    setBusyArvore(true);
    try {
    await guardarRascunho(`excluir-arvore:${a.id}`, { arvore: a, confirmado: false }, a.empresa_id);
    if (!navigator.onLine) throw new Error('Solicitação guardada no aparelho. Conecte para excluir a árvore com segurança.');
    const { error } = await supabase.from('arvores').delete().eq('id', a.id).eq('empresa_id', a.empresa_id);
    if (error) throw new Error(error.message);
    await qc.invalidateQueries({ queryKey: ["arvores"] });
    toast.success("Árvore excluída");
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Não foi possível excluir'); }
    finally { setBusyArvore(false); }
  }

  const encerradas = useMemo(() => new Set((autex.data ?? []).filter((a) => a.encerrado).map((a) => a.numero)), [autex.data]);

  async function alternarEncerrado(numero: string, encerrado: boolean) {
    if (!isAdmin) return;
    setBusyAutex(numero);
    try {
    const manejo = autex.data?.find(a => a.numero === numero);
    if (!manejo) throw new Error('Manejo não encontrado');
    await fila().enfileirar({ tipo: 'campo_update', tabela: 'autex', chave: 'numero', alvo: numero, empresa_id: manejo.empresa_id, dados: { encerrado: !encerrado }, log: await capturarLog('Situação do manejo alterada', numero) });
    await qc.invalidateQueries({ queryKey: ["autex"] });
    toast.success('Situação do manejo guardada — aguarda confirmação na nuvem');
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Não foi possível guardar'); }
    finally { setBusyAutex(''); }
  }

  async function excluirManejo(numero: string) {
    if (!isAdmin) return;
    if ((toras.data ?? []).some((t) => t.autex === numero)) { toast.error("Este manejo tem toras lançadas e não pode ser excluído. Use Encerrar."); return; }
    const n = (arvores.data ?? []).filter((a) => a.autex === numero).length;
    if (!window.confirm(`Excluir o manejo ${numero} e suas ${n} árvores da Base? Essa ação não pode ser desfeita.`)) return;
    setBusyAutex(numero);
    try {
    await guardarRascunho(`excluir-manejo:${numero}`, { numero, confirmado: false });
    if (!navigator.onLine) throw new Error('Solicitação guardada no aparelho. Conecte para excluir o manejo com segurança.');
    // Exclui mapas_exploracao, rastros_gps, arvores e a AUTEX numa única transação no banco
    const { error } = await supabase.rpc("excluir_manejo", { _autex: numero });
    if (error) throw new Error(error.message);
    await Promise.all([qc.invalidateQueries({ queryKey: ["autex"] }), qc.invalidateQueries({ queryKey: ["arvores"] })]);
    toast.success("Manejo excluído");
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Não foi possível excluir'); }
    finally { setBusyAutex(''); }
  }

  // Mesma lógica das colunas EXPL. e VOL.EXPL da planilha
  const volExpl = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of toras.data ?? []) { const k = chaveArvore(t.arvore, t.autex); m.set(k, (m.get(k) ?? 0) + Number(t.volume)); }
    return m;
  }, [toras.data]);

  const candidatas = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (arvores.data ?? []).filter((a) => {
      const enc = encerradas.has(a.autex);
      if (filtro === "encerradas" ? !enc : enc) return false;
      const expl = volExpl.has(chaveArvore(a.numero, a.autex));
      if (filtro === "exploradas" && !expl) return false;
      if (filtro === "nao" && expl) return false;
      if (!s) return true;
      return String(a.numero) === s || a.nome_vulgar.toLowerCase().includes(s) || a.picada === s || a.autex.toLowerCase() === s;
    });
  }, [arvores.data, volExpl, encerradas, q, filtro]);

  const lista = useMemo(() => filtrarBase(candidatas, especiesSelecionadas, categoriasSelecionadas), [candidatas, especiesSelecionadas, categoriasSelecionadas]);
  const resumo = useMemo(() => resumoBase(lista), [lista]);
  const resumoEssencias = useMemo(() => {
    const especies = new Map<string, { nome: string; quantidade: number; volume: number; real: number; virtual: number }>();
    for (const a of lista) {
      const nome = a.nome_vulgar.trim() || "Não informada";
      const item = especies.get(nome) ?? { nome, quantidade: 0, volume: 0, real: 0, virtual: 0 };
      item.quantidade++;
      item.volume += Number(a.volume) || 0;
      item.real += volExpl.get(chaveArvore(a.numero, a.autex)) ?? 0;
      item.virtual += volumesVirtuais.get(JSON.stringify([a.empresa_id, a.autex, a.numero])) ?? 0;
      especies.set(nome, item);
    }
    return [...especies.values()].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [lista, volExpl, volumesVirtuais]);
  const filtrosAtivos = especiesSelecionadas.length > 0 || categoriasSelecionadas.length > 0;
  const alternarFiltro = (valor: string, selecionados: string[], atualizar: (valores: string[]) => void) => atualizar(selecionados.includes(valor) ? selecionados.filter(v => v !== valor) : [valor]);
  async function gerarPdfBase() {
    if (!toras.data || consultaVirtuais.isError) { toast.error("Não foi possível carregar as seções para o relatório."); return; }
    setGerandoPdf(true);
    try {
      const nomes: Record<Filtro, string> = { todas: "Todas", exploradas: "Exploradas", nao: "Não exploradas", encerradas: "Encerradas" };
      setPdfBase(await exportarPdfBase(lista, toras.data, virtuais, nomes[filtro]));
    } catch { toast.error("Não foi possível gerar o PDF."); }
    finally { setGerandoPdf(false); }
  }
  const volInv = resumo.volume;
  const volEx = lista.reduce((n, a) => n + (volExpl.get(chaveArvore(a.numero, a.autex)) ?? 0), 0);
  const saldoVirtual = lista.reduce((n, a) => n + (volumesVirtuais.get(JSON.stringify([a.empresa_id, a.autex, a.numero])) ?? 0), 0);

  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-bold uppercase">Base · Ficha de campo</h1>
      <div className="flex flex-wrap gap-2">{isAdmin && <Button asChild variant="outline"><Link to="/importar"><FileUp /> Importar PDF ou Excel</Link></Button>}<Button variant="outline" disabled={gerandoPdf || arvores.isLoading || toras.isLoading || consultaVirtuais.isLoading || !lista.length} onClick={() => void gerarPdfBase()}>Exportar árvores em PDF</Button></div>
      <details open className="rounded-xl border bg-card">
        <summary className="cursor-pointer p-4 font-semibold">Resumo por essência · ficha de campo</summary>
        <div className="space-y-3 border-t p-4">
          <p className="text-xs text-muted-foreground">Árvores e volumes do inventário nos filtros atuais. O total projetado soma o volume real ao aproveitado, que é uma simulação. Deslize a tabela para o lado para ver todos os valores.</p>
          <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left"><th className="p-2">Essência</th><th className="p-2 text-right">Árvores</th><th className="p-2 text-right">Inventário (m³)</th><th className="p-2 text-right">Explorado real (m³)</th><th className="p-2 text-right">Aproveitado (simulação, m³)</th><th className="p-2 text-right">Real + aproveitado (m³)</th></tr></thead><tbody>
            {resumoEssencias.map((e) => <tr key={e.nome} className="border-b"><td className="p-2">{e.nome}</td><td className="p-2 text-right">{e.quantidade}</td><td className="p-2 text-right">{fmtM3(e.volume)}</td><td className="p-2 text-right">{toras.isLoading || !toras.data ? "—" : fmtM3(e.real)}</td><td className="p-2 text-right text-amber-700 dark:text-yellow-300">{consultaVirtuais.isLoading || consultaVirtuais.isError ? "—" : fmtM3(e.virtual)}</td><td className="p-2 text-right">{toras.isLoading || !toras.data || consultaVirtuais.isLoading || consultaVirtuais.isError ? "—" : fmtM3(e.real + e.virtual)}</td></tr>)}
          </tbody></table></div>
          {!resumoEssencias.length && <p className="text-sm text-muted-foreground">Nenhuma árvore nos filtros atuais.</p>}
          <div className="text-sm font-semibold">Abrir AUTEX</div>
          <div className="grid gap-2 sm:grid-cols-2">
            {(autex.data ?? []).filter((a) => filtro === "encerradas" ? a.encerrado : !a.encerrado).map((a) => {
              const exploraveis = filtrarArvoresAutex(arvores.data ?? [], a.numero, a.empresa_id);
              const volume = exploraveis.reduce((s, arvore) => s + Number(arvore.volume ?? 0), 0);
              return <Button asChild key={a.numero} variant="outline" className="h-auto min-h-20 justify-start p-3 text-left"><Link to="/base/$autex" params={{ autex: a.numero }}><MapIcon className="shrink-0 text-primary" /><span className="min-w-0 flex-1"><span className="block break-words font-display text-lg font-bold">{a.numero}</span><span className="block text-xs font-normal text-muted-foreground">{exploraveis.length} árvores exploráveis · {fmtM3(volume)} m³{a.encerrado ? " · encerrado" : " · em andamento"}</span></span><ChevronRight className="shrink-0" /></Link></Button>;
            })}
          </div>
        </div>
      </details>
      <Input placeholder="Buscar nº, espécie, picada ou AUTEX" value={q} onChange={(e) => setQ(e.target.value)} className="h-11" />
      <div className="flex flex-wrap gap-2">
        {(["todas", "exploradas", "nao", "encerradas"] as Filtro[]).map((k) => (
          <Button key={k} size="sm" variant={filtro === k ? "default" : "outline"} onClick={() => setFiltro(k)}>
            {k === "todas" ? "Todas" : k === "exploradas" ? "Exploradas" : k === "nao" ? "Não exploradas" : "Encerradas"}
          </Button>
        ))}
        {isAdmin && (
          <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setVerManejos(!verManejos)}>
            {verManejos ? "Fechar manejos" : "Gerenciar manejos"}
          </Button>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <FiltroBase titulo="Espécie" valores={candidatas.map(a => a.nome_vulgar)} selecionados={especiesSelecionadas} onChange={setEspeciesSelecionadas} />
        <FiltroBase titulo="Categoria" valores={candidatas.map(a => categoriaBase(a.categoria))} selecionados={categoriasSelecionadas} onChange={setCategoriasSelecionadas} />
        <Button size="sm" variant="outline" onClick={() => setCategoriasSelecionadas(["A explorar"])}>A explorar</Button>
        {filtrosAtivos && <Button size="sm" variant="ghost" onClick={() => { setEspeciesSelecionadas([]); setCategoriasSelecionadas([]); }}>Limpar filtros</Button>}
      </div>
      {isAdmin && verManejos && (
        <div className="bg-card border rounded-xl divide-y">
          <div className="p-3 text-sm font-semibold">Manejos (AUTEX) — encerrar arquiva a base sem apagar nada</div>
          {(autex.data ?? []).map((a) => (
            <div key={a.numero} className="p-3 flex items-center gap-3">
              <div className="flex-1 min-w-0">
                <div className="font-medium">{a.numero}{a.descricao && <span className="text-muted-foreground font-normal"> · {a.descricao}</span>}</div>
                {a.encerrado && <div className="text-xs text-muted-foreground">Manejo encerrado · arquivado</div>}
              </div>
              <Button size="sm" variant={a.encerrado ? "outline" : "secondary"} disabled={busyAutex === a.numero} onClick={() => alternarEncerrado(a.numero, a.encerrado)}>
                {a.encerrado ? "Reabrir" : "Encerrar"}
              </Button>
              <Button size="sm" variant="ghost" aria-label={`Excluir manejo ${a.numero}`} disabled={busyAutex === a.numero} onClick={() => excluirManejo(a.numero)}><Trash2 /></Button>
            </div>
          ))}
          {autex.data?.length === 0 && <div className="p-3 text-sm text-muted-foreground">Nenhuma AUTEX cadastrada ainda.</div>}
        </div>
      )}
      <div className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
        <div className="bg-card border rounded-lg p-2"><div className="text-xs text-muted-foreground">Árvores</div><div className="font-display text-xl font-bold">{resumo.quantidade}</div><div className="text-xs text-muted-foreground">exploráveis de {resumo.censo} no filtro</div></div>
        <div className="bg-card border rounded-lg p-2"><div className="text-xs text-muted-foreground">Vol. inventário</div><div className="font-display text-xl font-bold">{fmtM3(volInv)}</div></div>
        <div className="bg-card border rounded-lg p-2"><div className="text-xs text-muted-foreground">Vol. explorado</div><div className="font-display text-xl font-bold">{fmtM3(volEx)}</div></div>
        <div className="bg-card border rounded-lg p-2"><div className="text-xs text-amber-700 dark:text-yellow-300">Aproveitamento de Toras</div>{consultaVirtuais.isError && <p role="alert" className="text-xs text-destructive">Falha ao atualizar simulações compartilhadas. Confira a sincronização.</p>}<div className="font-display text-xl font-bold text-amber-700 dark:text-yellow-300">{fmtM3(saldoVirtual)}</div><div className="text-xs text-muted-foreground">m³ · simulação da empresa</div></div>
      </div>
      <div className="bg-card border rounded-xl divide-y">
        {lista.slice(0, lim).map((a) => {
          const ve = volExpl.get(chaveArvore(a.numero, a.autex));
          const vv = volumesVirtuais.get(JSON.stringify([a.empresa_id, a.autex, a.numero]));
          return (
            <div key={a.id} className="p-3">
              <div className="flex items-center gap-3">
                <div className="font-display text-xl font-bold w-14">{a.numero}</div>
                <div className="flex-1 min-w-0">
                  <div className="font-medium truncate"><button type="button" className="text-left underline-offset-2 hover:underline" onClick={() => alternarFiltro(a.nome_vulgar, especiesSelecionadas, setEspeciesSelecionadas)}>{a.nome_vulgar}</button>{a.nome_cientifico && <span className="text-muted-foreground italic font-normal"> · {a.nome_cientifico}</span>}</div>
                  <div className="text-xs text-muted-foreground">
                    Picada {a.picada ?? "–"} · CAP {a.cap ?? "–"} · DAP {a.dap ? Number(a.dap).toFixed(1) : "–"} · H {a.altura ?? "–"} m · AUTEX {a.autex || "—"}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-semibold">{fmtM3(Number(a.volume ?? 0))}</div>
                  <button type="button" className="text-xs text-muted-foreground underline-offset-2 hover:underline" onClick={() => alternarFiltro(categoriaBase(a.categoria), categoriasSelecionadas, setCategoriasSelecionadas)}>{categoriaBase(a.categoria)}</button>
                </div>
                {isAdmin && (
                  <div className="flex flex-col gap-1">
                    <Button size="icon" variant="ghost" aria-label={`Editar árvore ${a.numero}`} onClick={() => abrirEdicao(a)}><Pencil className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" aria-label={`Excluir árvore ${a.numero}`} disabled={busyArvore} onClick={() => excluirArvore(a)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                  </div>
                )}
              </div>
              <div className="mt-1 ml-[4.25rem] flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold">
              {ve !== undefined && (
                <div className="text-success">
                  ☑ Explorada · {fmtM3(ve)} m³ ({a.volume ? Math.round((ve / Number(a.volume)) * 100) : 0}% aproveitamento)
                </div>
              )}
              {vv !== undefined && (
                <div className="text-amber-700 dark:text-yellow-300">
                  Apv de tora (simulação) · {fmtM3(vv)} m³ ({Number(a.volume) > 0 ? `${Math.round(vv / Number(a.volume) * 100)}% do volume da Base` : "percentual indisponível"})
                  {ve !== undefined && Number(a.volume) > 0 && ` · Real + apv de tora: ${Math.round((ve + vv) / Number(a.volume) * 100)}% projetado`}
                </div>
              )}
              </div>
            </div>
          );
        })}
        {arvores.isLoading && <div className="p-4 text-sm text-muted-foreground">Carregando…</div>}
        {!arvores.isLoading && lista.length === 0 && <div className="p-4 text-sm text-muted-foreground">Nenhuma árvore. Importe sua planilha pela tela inicial.</div>}
      </div>
      {lista.length > lim && <Button variant="outline" className="w-full" onClick={() => setLim(lim + 200)}>Mostrar mais</Button>}
      <Dialog open={!!pdfBase} onOpenChange={(aberto) => { if (!aberto) setPdfBase(null); }}><DialogContent><DialogHeader><DialogTitle>Relatório pronto</DialogTitle></DialogHeader>{pdfBase && <Button onClick={() => void salvarArquivo(pdfBase).catch(() => toast.error("Não foi possível salvar o PDF."))}>Salvar ou compartilhar PDF</Button>}</DialogContent></Dialog>
      <Dialog open={isAdmin && !!editando} onOpenChange={(o) => { if (!o) setEditando(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Editar árvore {editando?.numero}</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1"><Label>Número</Label><Input inputMode="numeric" value={form.numero ?? ""} onChange={(e) => setForm({ ...form, numero: e.target.value })} /></div>
            <div className="space-y-1"><Label>Espécie</Label><Input value={form.nome_vulgar ?? ""} onChange={(e) => setForm({ ...form, nome_vulgar: e.target.value })} /></div>
            <div className="col-span-2 space-y-1"><Label>Nome científico</Label><Input value={form.nome_cientifico ?? ""} onChange={(e) => setForm({ ...form, nome_cientifico: e.target.value })} /></div>
            <div className="space-y-1"><Label>CAP (cm)</Label><Input inputMode="decimal" value={form.cap ?? ""} onChange={(e) => setForm({ ...form, cap: e.target.value })} /></div>
            <div className="space-y-1"><Label>DAP (cm)</Label><Input inputMode="decimal" value={form.dap ?? ""} onChange={(e) => setForm({ ...form, dap: e.target.value })} /></div>
            <div className="space-y-1"><Label>Altura (m)</Label><Input inputMode="decimal" value={form.altura ?? ""} onChange={(e) => setForm({ ...form, altura: e.target.value })} /></div>
            <div className="space-y-1"><Label>Volume (m³)</Label><Input inputMode="decimal" value={form.volume ?? ""} onChange={(e) => setForm({ ...form, volume: e.target.value })} /></div>
            <div className="space-y-1"><Label>Categoria</Label><Input value={form.categoria ?? ""} onChange={(e) => setForm({ ...form, categoria: e.target.value })} /></div>
            <div className="space-y-1"><Label>Picada</Label><Input value={form.picada ?? ""} onChange={(e) => setForm({ ...form, picada: e.target.value })} /></div>
            <div className="col-span-2 space-y-1"><Label>AUTEX</Label><Input value={form.autex ?? ""} onChange={(e) => setForm({ ...form, autex: e.target.value })} /></div>
          </div>
          <Button className="w-full" disabled={busyArvore} onClick={salvarEdicao}>Salvar alterações</Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
