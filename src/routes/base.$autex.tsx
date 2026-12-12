import { RotaAutex } from "@/components/RotaAutex";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ArrowLeft, Archive, RotateCcw, Plus, FileSpreadsheet, FileText } from "lucide-react";
import { toast } from "sonner";
import { arvoresQuery, autexQuery, torasQuery } from "@/lib/data";
import { filtrarArvoresAutex } from "@/lib/arvores-exploraveis";
import { RomaneioVirtualForm } from "@/components/RomaneioVirtualForm";
import { formatarVolumeVirtual } from "@/lib/romaneio-virtual";
import { SimularArvoresEmPe } from "@/components/SimularArvoresEmPe";
import { LimitesAutex } from "@/components/LimitesAutex";
import { useFilaOffline } from "@/hooks/useFilaOffline";
import { projetarDados } from "@/lib/offline/projecao";
import { getEmpresaAtiva } from "@/lib/empresa";
import { pode } from "@/lib/funcoes";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { estaOnline } from "@/lib/offline/sync";
import { fmtM3 } from "@/lib/volume";
import { fila } from '@/lib/offline/fila';
import { capturarLog } from '@/lib/registro';
import { backupTorasVirtuais, exportarTorasVirtuais, exportarVirtuaisSinaflor, sugerirToraVirtual, listarArvoresEmPeParaSimular, type ToraVirtual } from "@/lib/toras-virtuais";
import { useTorasVirtuais } from "@/hooks/useTorasVirtuais";
import { enfileirarVirtuais, projetarVirtuais, confirmarLancamentoVirtuais, concluirRomaneioVirtuais, chaveVirtual } from "@/lib/toras-virtuais-sync";
import { filtrarStatusVirtuais, pendentesVirtuaisSinaflor, type StatusVirtual } from "@/lib/toras-virtuais";
import { lerCopiaVirtuais } from "@/lib/toras-virtuais-restaurar";
import { salvarArquivo, compartilharArquivoExato, type ArquivoGerado } from "@/lib/arquivo";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const Route = createFileRoute("/base/$autex")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Ficha de campo do manejo — Manejo Florestal" },
      { name: "description", content: "Ficha de campo vinculada por AUTEX." },
      { property: "og:title", content: "Ficha de campo do manejo — Manejo Florestal" },
      { property: "og:description", content: "Acompanhe a exploração florestal e a localização das árvores por AUTEX." },
    ],
  }),
  component: ManejoPage,
});

function ManejoPage() {
  const { autex: numero } = Route.useParams();
  const arvores = useQuery(arvoresQuery);
  const toras = useQuery(torasQuery);
  const autex = useQuery(autexQuery);
  const { isAdmin: adminEmpresa, isSuperAdmin, papel, empresaId } = useAuth();
  const isAdmin = adminEmpresa || isSuperAdmin || papel === "romaneador";
  const qc = useQueryClient();
  const [mostrarTodas, setMostrarTodas] = useState(false);
  const [apenasAExplorar, setApenasAExplorar] = useState(false);
  const [aba, setAba] = useState<"ficha" | "sugeridas">("ficha");
  const [salvandoVirtual, setSalvandoVirtual] = useState(false);
  const [percentualTexto, setPercentualTexto] = useState("70");
  const percentual = Number(percentualTexto.replace(",", "."));
  const percentualValido = percentualTexto.trim() !== "" && Number.isFinite(percentual) && percentual >= 1 && percentual <= 150;
  const [especie, setEspecie] = useState("todas");
  const [minPct, setMinPct] = useState(0);
  const [busy, setBusy] = useState(false);
  const [arquivo, setArquivo] = useState<ArquivoGerado | null>(null);
  const [selecionadasVirtuais, setSelecionadasVirtuais] = useState<Set<string>>(new Set());
  const [cargaVirtual, setCargaVirtual] = useState<{ empresa: string; autex: string; ids: string[] } | null>(null);
  const [gerando, setGerando] = useState(false);
  const [statusVirtual, setStatusVirtual] = useState<StatusVirtual>('pendentes');
  const [csv, setCsv] = useState<{ arquivo: ArquivoGerado; toras: ToraVirtual[]; empresa: string } | null>(null);
  const pendentes = useFilaOffline();
  const empresa = getEmpresaAtiva() ?? empresaId;
  const consultaVirtuais = useTorasVirtuais(empresa, numero);
  const virtuais = consultaVirtuais.toras;
  const manejo = projetarDados("autex", autex.data ?? [], pendentes.itens, empresa).find(a => a.numero === numero && a.empresa_id === empresa);
  const arvoresLocais = useMemo(() => projetarDados('arvores', arvores.data ?? [], pendentes.itens, empresa), [arvores.data, pendentes.itens, empresa]);
  const torasLocais = useMemo(() => projetarDados('toras', toras.data ?? [], pendentes.itens, empresa), [toras.data, pendentes.itens, empresa]);
  const lista = useMemo(() => filtrarArvoresAutex(arvoresLocais, numero, empresa, mostrarTodas).filter(a => !apenasAExplorar || (a.categoria ?? "").trim().toLowerCase().replace(/\s+/g, " ") === "a explorar").sort((a, b) => a.numero - b.numero), [arvoresLocais, numero, empresa, mostrarTodas, apenasAExplorar]);
  const encerrado = manejo?.encerrado ?? false;
  const emPePendentes = useMemo(() => encerrado ? [] : listarArvoresEmPeParaSimular(arvoresLocais, torasLocais, virtuais, numero, empresa), [encerrado, arvoresLocais, torasLocais, virtuais, numero, empresa]);
  const simulacaoPronta = !!empresa && !!manejo && !!arvores.data && !!toras.data && !!consultaVirtuais.data
    && !pendentes.carregando && !pendentes.erro && !arvores.isError && !toras.isError && !consultaVirtuais.isError && !salvandoVirtual;

  async function guardarSimulacoesEmPe(secoes: ToraVirtual[]) {
    if (!empresa || !simulacaoPronta || encerrado) throw new Error('Aguarde os dados locais e confirme que o manejo está aberto.');
    setSalvandoVirtual(true);
    try {
      const atuais = await fila().listar();
      const baseArvores = qc.getQueryData<typeof arvoresLocais>(arvoresQuery.queryKey) ?? arvoresLocais;
      const baseToras = qc.getQueryData<typeof torasLocais>(torasQuery.queryKey) ?? torasLocais;
      const baseVirtuais = qc.getQueryData<ToraVirtual[]>(['toras-virtuais', empresa]) ?? consultaVirtuais.data ?? [];
      const atuaisManejos = projetarDados('autex', qc.getQueryData<typeof autex.data>(autexQuery.queryKey) ?? [], atuais, empresa);
      if (!atuaisManejos.some(m => m.empresa_id === empresa && m.numero === numero && !m.encerrado)) throw new Error('O manejo foi encerrado ou não está disponível.');
      const disponiveis = listarArvoresEmPeParaSimular(projetarDados('arvores', baseArvores, atuais, empresa), projetarDados('toras', baseToras, atuais, empresa), projetarVirtuais(baseVirtuais, atuais, empresa), numero, empresa);
      if (secoes.some(t => t.empresaId !== empresa || t.autex !== numero || !disponiveis.some(a => a.numero === t.arvore))) throw new Error('Uma árvore já possui lançamento ou deixou de estar em pé. Atualize a sequência antes de confirmar.');
      await enfileirarVirtuais(empresa, secoes);
    } finally { setSalvandoVirtual(false); }
  }

  async function removerVirtual(t: ToraVirtual) {
    if (!empresa || salvandoVirtual) return;
    setSalvandoVirtual(true);
    try { await enfileirarVirtuais(empresa, [], [t]); toast.success("Exclusão virtual guardada para sincronização."); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível guardar a exclusão."); }
    finally { setSalvandoVirtual(false); }
  }
  async function restaurarVirtual(arquivo: File) {
    if (!empresa || salvandoVirtual) return;
    setSalvandoVirtual(true);
    try {
      const toras = await lerCopiaVirtuais(await arquivo.arrayBuffer(), arquivo.name, empresa, numero);
      await enfileirarVirtuais(empresa, toras);
      toast.success(`${toras.length} seções guardadas para sincronização, sem duplicar identidades existentes.`);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível restaurar a cópia."); }
    finally { setSalvandoVirtual(false); }
  }
  async function novaSecao(a: typeof lista[number]) {
    if (!empresa || salvandoVirtual) return;
    if (!percentualValido) { toast.error("Informe um aproveitamento projetado entre 1% e 150%."); return; }
    if (!toras.data) { toast.error("Carregue as toras físicas antes de criar uma seção virtual."); return; }
    setSalvandoVirtual(true);
    try {
      const v = sugerirToraVirtual(a, torasLocais.filter(t => t.empresa_id === empresa), virtuais, percentual, empresa);
      if (!v) { toast.info("Aproveitamento já foi atingido pelas toras físicas e/ou sugestões existentes."); return; }
      await enfileirarVirtuais(empresa, [v]); toast.success(`Seção virtual ${v.secao} sugerida. Ela não entra no estoque físico.`);
    } catch (erro) { toast.error(erro instanceof Error ? erro.message : "Não foi possível sugerir a seção virtual."); }
    finally { setSalvandoVirtual(false); }
  }
  const especies = useMemo(() => [...new Set(virtuais.map((t) => t.especie))].sort((a, b) => a.localeCompare(b, "pt-BR")), [virtuais]);
  const filtradas = useMemo(() => virtuais.filter((t) => (especie === "todas" || t.especie === especie) && t.percentualProjetado >= minPct).sort((a, b) => a.percentualProjetado - b.percentualProjetado || a.especie.localeCompare(b.especie, "pt-BR") || a.arvore - b.arvore), [virtuais, especie, minPct]);
  const sugeridas = filtrarStatusVirtuais(filtradas, statusVirtual);
  const selecionadasCarga = virtuais.filter(t => selecionadasVirtuais.has(chaveVirtual(t)));
  const volumeSelecionado = selecionadasCarga.reduce((s, t) => s + Math.round(t.volumeProjetado * 10000), 0) / 10000;
  const pendentesCsv = pendentesVirtuaisSinaflor(sugeridas);
  const podeConfirmar = pode(papel, 'toras_lancar') || pode(papel, 'usuarios_gerenciar');
  async function registrarLancamento(lote: ToraVirtual[], reverter = false) {
    if (!empresa || !podeConfirmar) throw new Error('Sem permissão para confirmar lançamentos.');
    const ids = lote.map(t => {
      const atual = virtuais.find(v => chaveVirtual(v) === chaveVirtual(t));
      if (!atual || t.empresaId !== empresa) throw new Error('A empresa ou as seções mudaram. Atualize a lista.');
      return atual.id;
    });
    await confirmarLancamentoVirtuais(empresa, ids, reverter);
    toast.success('Confirmação guardada no aparelho para sincronização. Estoque físico preservado.');
  }
  async function alterarLancamento(lote: ToraVirtual[], reverter = false) {
    if (salvandoVirtual || !window.confirm(reverter ? `Desfazer a confirmação de ${lote.length} seções? Elas poderão ser exportadas novamente.` : `Confirmar o lançamento de ${lote.length} seções no Sinaflor?`)) return;
    setSalvandoVirtual(true);
    try { await registrarLancamento(lote, reverter); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Não foi possível guardar a confirmação.'); }
    finally { setSalvandoVirtual(false); }
  }
  async function concluirSugestoesRomaneio(lote: ToraVirtual[]) {
    if (!empresa) throw new Error('Selecione a empresa antes de concluir as sugestões.');
    const quantidade = await concluirRomaneioVirtuais(empresa, lote.map(t => t.id));
    const concluidas = new Set(lote.map(chaveVirtual));
    setSelecionadasVirtuais(atual => new Set([...atual].filter(id => !concluidas.has(id))));
    if (quantidade) toast.success(`${quantidade} sugestão(ões) marcada(s) como concluída(s) neste aparelho.`);
  }
  async function concluirCsv(confirmar: boolean) {
    if (!csv || salvandoVirtual) return;
    const lote = csv;
    setSalvandoVirtual(true);
    try {
      if (empresa !== lote.empresa) throw new Error('A empresa mudou. Gere o arquivo novamente.');
      if (lote.toras.some(t => !virtuais.some(v => chaveVirtual(v) === chaveVirtual(t) && !v.lancadaEm))) throw new Error('Uma seção já foi confirmada ou removida. Gere o CSV novamente.');
      if (await compartilharArquivoExato(lote.arquivo) === 'cancelado') return;
      if (confirmar) await registrarLancamento(lote.toras);
      setCsv(null);
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Não foi possível concluir a exportação.'); }
    finally { setSalvandoVirtual(false); }
  }
  const volumeReal = useMemo(() => (toras.data ?? []).filter((t) => t.autex === numero).reduce((s, t) => s + Number(t.volume ?? 0), 0), [toras.data, numero]);

  async function prepararArquivo(formato: "csv" | "excel" | "pdf") {
    if (!sugeridas.length) { toast.error(virtuais.length ? "Nenhuma sugestão passou pelos filtros. Confira espécie e percentual." : "Crie uma seção virtual antes de exportar."); return; }
    if (formato === "csv" && (!empresa || !toras.data)) { toast.error("Selecione a empresa e carregue as toras físicas antes de exportar o CSV."); return; }
    setGerando(true);
    try {
      if (formato === "csv") {
        const conflito = pendentesCsv.find(v => torasLocais.some(t => t.empresa_id === empresa && t.autex === v.autex && t.arvore === v.arvore && (t.secao ?? "").trim().toUpperCase() === v.secao.trim().toUpperCase()));
        if (conflito) throw new Error(`A árvore ${conflito.arvore}, seção ${conflito.secao}, já possui tora física. Confira antes de exportar.`);
      }
      if (formato === 'csv') setCsv({ arquivo: exportarVirtuaisSinaflor(pendentesCsv, empresa!, numero), toras: pendentesCsv.map(t => ({ ...t })), empresa: empresa! });
      else setArquivo(await exportarTorasVirtuais(sugeridas, formato, volumeReal));
    } catch (erro) { toast.error(erro instanceof Error ? erro.message : "Não foi possível gerar o arquivo."); }
    finally { setGerando(false); }
  }

  async function alternarEncerrado() {
    if (!isAdmin) return;
    if (!manejo || busy) return;
    if (!estaOnline()) { toast.error("Precisa de internet para encerrar ou reabrir o manejo"); return; }
    const acao = encerrado ? "reabrir" : "encerrar";
    if (!window.confirm(`Deseja ${acao} o manejo ${numero}? A ficha será preservada.`)) return;
    setBusy(true);
    try {
      await fila().enfileirar({ tipo: 'campo_update', tabela: 'autex', chave: 'numero', alvo: numero, empresa_id: manejo.empresa_id, dados: { encerrado: !encerrado }, log: await capturarLog(`Manejo ${acao}`, numero) });
      await qc.invalidateQueries({ queryKey: ['autex'] });
      toast.success('Alteração do manejo guardada — aguarda confirmação na nuvem');
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Não foi possível guardar a alteração'); }
    finally { setBusy(false); }
  }

  return (
    <div className="space-y-4">
      <Button asChild variant="ghost" size="sm" className="-ml-2"><Link to="/base"><ArrowLeft /> Voltar à Base</Link></Button>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs font-semibold uppercase text-muted-foreground">Manejo vinculado à ficha de campo</div>
          <h1 className="break-words text-3xl font-bold uppercase">AUTEX {numero}</h1>
          {manejo?.descricao && <p className="text-sm text-muted-foreground">{manejo.descricao}</p>}
          <p className="mt-1 text-sm">{lista.length} árvores · {fmtM3(lista.reduce((n, a) => n + Number(a.volume ?? 0), 0))} m³ no inventário · {apenasAExplorar ? "categoria A explorar" : mostrarTodas ? "todas as categorias" : "árvores exploráveis"}</p>
          {encerrado && <p className="mt-1 text-sm font-semibold text-muted-foreground">Manejo encerrado · histórico preservado para consulta</p>}
        </div>
        {isAdmin && manejo && <Button variant={encerrado ? "outline" : "secondary"} size="sm" disabled={busy} onClick={alternarEncerrado}>{encerrado ? <RotateCcw /> : <Archive />}{encerrado ? "Reabrir" : "Encerrar manejo"}</Button>}
      </header>

      {manejo && <RotaAutex key={manejo.empresa_id + manejo.numero} autex={manejo} podeEditar={pode(papel, "base_importar")} />}
      {manejo && <LimitesAutex key={manejo.empresa_id + manejo.numero} autex={manejo} podeEditar={pode(papel, "base_importar")} />}
      <Tabs value={aba} onValueChange={(v) => setAba(v as typeof aba)}>
        <TabsList className="grid w-full grid-cols-2"><TabsTrigger value="ficha">Árvores e seções</TabsTrigger><TabsTrigger value="sugeridas">Toras sugeridas ({virtuais.length})</TabsTrigger></TabsList>
      <TabsContent value="ficha" className="mt-4 space-y-3">
        <Button size="sm" variant={apenasAExplorar ? "default" : "outline"} onClick={() => setApenasAExplorar(!apenasAExplorar)}>A explorar</Button>
        <label className="flex cursor-pointer items-start gap-2 text-sm"><input type="checkbox" checked={mostrarTodas} onChange={(e) => setMostrarTodas(e.target.checked)} className="mt-1" /><span>Mostrar também substitutas e protegidas (Porta semente / Remanescente / Outras e categorias não informadas)</span></label>
        <section className="overflow-hidden rounded-xl border bg-card">
          <div className="border-b p-3 text-sm text-muted-foreground">Esta ficha permanece vinculada à AUTEX {numero}, inclusive depois do encerramento.</div>
          <div className="divide-y">
            {lista.map((a) => { const fisicas = (toras.data ?? []).filter((t) => t.empresa_id === empresa && t.arvore === a.numero && t.autex === a.autex); const virt = virtuais.filter((t) => t.arvore === a.numero && t.autex === a.autex); const volumeBase = a.volume == null ? null : Number(a.volume); const volumeTracado = fisicas.reduce((s, t) => s + Number(t.volume ?? 0), 0); const aproveitamento = volumeBase != null && volumeBase > 0 ? volumeTracado / volumeBase * 100 : null; const volumeVirtual = virt.reduce((s, t) => s + Number(t.volumeProjetado || 0), 0); const aproveitamentoVirtual = volumeBase != null && volumeBase > 0 ? volumeVirtual / volumeBase * 100 : null; return <div key={a.id} className="p-3">
              <div className="flex items-start gap-3">
                <div className="w-14 shrink-0 font-display text-xl font-bold">{a.numero}</div>
                <div className="min-w-0 flex-1"><div className="font-semibold">{a.nome_vulgar}</div>{a.nome_cientifico && <div className="text-xs italic text-muted-foreground">{a.nome_cientifico}</div>}<div className="text-xs text-muted-foreground">Picada {a.picada ?? "—"} · CAP {a.cap ?? "—"} · DAP {a.dap ?? "—"} · H {a.altura ?? "—"} m</div></div>
                <div className="text-right text-sm font-semibold">{volumeBase == null ? "—" : fmtM3(volumeBase)}</div>
              </div>
              <div className="ml-[4.25rem] mt-1 text-xs">
                {a.abatida_em && <div className="font-semibold text-destructive">Abatida em {new Date(a.abatida_em).toLocaleString("pt-BR")}</div>}
                <div className="mt-2 grid grid-cols-1 gap-1 rounded-md bg-muted/50 p-2 sm:grid-cols-2 lg:grid-cols-4" aria-label={`Volumes reais da árvore ${a.numero}`}>
                  <div>Volume da Base: <b>{volumeBase == null ? "Não informado" : `${fmtM3(volumeBase)} m³`}</b></div>
                  <div>Já traçado (real): <b>{toras.isLoading ? "Carregando…" : !toras.data ? "Não disponível" : `${fmtM3(volumeTracado)} m³`}</b></div>
                  <div>Aproveitamento real: <b>{toras.isLoading ? "Carregando…" : !toras.data || aproveitamento == null ? "Não disponível" : `${aproveitamento.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`}</b></div>
                  <div className="text-amber-700 dark:text-yellow-300">Aproveitamento virtual: <b>{aproveitamentoVirtual == null ? "Não disponível" : `${aproveitamentoVirtual.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`}</b> <span className="text-xs">(simulação)</span></div>
                </div>
                <details className="mt-2 rounded border p-2"><summary className="cursor-pointer font-medium">Ver seções da árvore ({fisicas.length} física(s) · {virt.length} virtual(is))</summary><div className="mt-2 space-y-1">{fisicas.map((t) => <div key={t.plaqueta}>Seção {t.secao ?? "sem seção"} · <b>REAL</b> · {fmtM3(Number(t.volume ?? 0))}</div>)}{virt.map((t) => <div key={t.id} className="rounded bg-amber-100 px-2 py-1 text-amber-900">Seção {t.secao} · <b>VIRTUAL</b> · {fmtM3(t.volumeProjetado)} · {t.percentualProjetado}% projetado</div>)}{!fisicas.length && !virt.length && <div className="text-muted-foreground">Nenhuma seção registrada.</div>}</div></details>
                <div className="mt-2"><Button size="sm" variant="outline" disabled={salvandoVirtual || consultaVirtuais.isLoading} onClick={() => void novaSecao(a)}><Plus /> Nova seção virtual</Button></div>
              </div>
            </div>})}
          </div>
          {arvores.isLoading && <div className="p-4 text-sm text-muted-foreground">Carregando ficha…</div>}
          {!arvores.isLoading && !lista.length && <div className="p-4 text-sm text-muted-foreground">{mostrarTodas ? "Nenhuma árvore vinculada a esta AUTEX." : "Nenhuma árvore explorável encontrada. Marque a opção acima para consultar as demais categorias."}</div>}
        </section>
      </TabsContent>
      <TabsContent value="sugeridas" className="mt-4 space-y-3">
        <section className="rounded-xl border bg-card p-3 space-y-2"><div aria-live="polite" className="font-semibold">Carga simulada: {selecionadasCarga.length} toras · {formatarVolumeVirtual(volumeSelecionado)} m³</div><p className="text-xs text-muted-foreground">A seleção é mantida ao mudar os filtros. Inclui {selecionadasCarga.filter(t => !sugeridas.some(v => chaveVirtual(v) === chaveVirtual(t))).length} seções fora dos filtros atuais.</p><div className="flex flex-wrap gap-2"><Button variant="outline" disabled={!sugeridas.length} onClick={() => setSelecionadasVirtuais(new Set(sugeridas.map(chaveVirtual)))}>Selecionar todas filtradas</Button><Button variant="ghost" disabled={!selecionadasCarga.length} onClick={() => setSelecionadasVirtuais(new Set())}>Limpar seleção</Button>{!!empresa && selecionadasCarga.length > 0 && <Button onClick={() => setCargaVirtual({ empresa, autex: numero, ids: selecionadasCarga.map(chaveVirtual) })}>Gerar Romaneio Simulado</Button>}</div></section>
        <div className="flex flex-wrap gap-2" aria-label="Status de lançamento Sinaflor">{(['pendentes', 'concluidas', 'lancadas', 'todas'] as const).map(s => <Button key={s} size="sm" variant={statusVirtual === s ? 'default' : 'outline'} aria-pressed={statusVirtual === s} onClick={() => setStatusVirtual(s)}>{s === 'pendentes' ? 'Pendentes' : s === 'concluidas' ? 'Concluídas' : s === 'lancadas' ? 'Lançadas no Sinaflor' : 'Todas'} ({filtrarStatusVirtuais(filtradas, s).length})</Button>)}</div>
        {podeConfirmar && <div className="flex flex-wrap gap-2"><Button disabled={salvandoVirtual || !pendentesCsv.length} onClick={() => void alterarLancamento(pendentesCsv)}>Confirmar lançamento ({pendentesCsv.length} filtradas)</Button><Button variant="outline" disabled={salvandoVirtual || !sugeridas.some(t => t.lancadaEm)} onClick={() => void alterarLancamento(sugeridas.filter(t => t.lancadaEm), true)}>Desfazer confirmação das filtradas</Button></div>}
        {empresa && <SimularArvoresEmPe key={empresa + ':' + numero} pendentes={emPePendentes} empresa={empresa} percentual={percentual} pronto={simulacaoPronta} salvar={guardarSimulacoesEmPe} />}

        <section className="rounded-xl border bg-card p-3 space-y-2"><p className="text-sm font-semibold">Cópia das toras virtuais</p><p className="text-xs text-muted-foreground">Salva todas as simulações disponíveis desta AUTEX, com os quatro diâmetros e dados originais. Guarde o arquivo em local seguro.</p><Button variant="outline" disabled={!empresa || !virtuais.length} onClick={() => { try { if (!empresa) return; void salvarArquivo(backupTorasVirtuais(empresa, numero, virtuais)).catch(() => toast.error("Não foi possível salvar a cópia.")); } catch (erro) { toast.error(erro instanceof Error ? erro.message : "Não foi possível gerar a cópia."); } }}><FileText /> Salvar cópia completa</Button><label className="block text-sm">Restaurar cópia completa (JSON ou Excel)<input type="file" accept=".json,.xlsx" disabled={!empresa || salvandoVirtual} onChange={e => { const f = e.target.files?.[0]; if (f) void restaurarVirtual(f); e.target.value = ""; }} /></label><p className="text-xs text-muted-foreground">O Excel antigo não contém a empresa: importe apenas o arquivo desta empresa e AUTEX. A cópia JSON preserva os dados originais completos.</p>{consultaVirtuais.isError && <p role="alert" className="text-destructive">Não foi possível atualizar as simulações compartilhadas. Confira a sincronização e a migration do banco.</p>}</section>
        <div className="rounded-xl border border-amber-400 bg-amber-50 p-3 text-amber-950 space-y-2"><p className="text-sm font-semibold">Exportar estimativas para SINAFLOR</p><p className="text-xs">As medidas são estimadas, não aferidas. Confira se o órgão ambiental aceita essas informações antes de importá-las.</p><Button variant="outline" disabled={gerando || salvandoVirtual || !pendentesCsv.length} onClick={() => void prepararArquivo("csv")}><FileSpreadsheet /> Exportar CSV Sinaflor ({pendentesCsv.length} pendentes)</Button></div>
        <section className="rounded-xl border bg-card p-3 space-y-3"><div><div className="font-semibold">Sugerir medidas estimadas</div><p className="text-xs text-muted-foreground">Usa inventário da árvore e, quando houver, as medidas das seções físicas. Esta simulação é compartilhada com a empresa e não é oficial.</p></div><label className="block text-sm" htmlFor="percentual-projetado">Aproveitamento projetado (%)</label><input id="percentual-projetado" aria-invalid={!percentualValido} className="h-10 w-32 rounded-md border bg-background px-3" type="number" min="1" max="150" step="any" inputMode="decimal" value={percentualTexto} onChange={(e) => setPercentualTexto(e.target.value)} /><input aria-label="Ajustar aproveitamento projetado" className="mt-2 block w-full" type="range" min="1" max="150" step="1" value={percentualValido ? percentual : 1} onChange={(e) => setPercentualTexto(e.target.value)} />{!percentualValido && <p className="text-xs text-destructive">Informe um valor entre 1 e 150%.</p>}<p className="text-xs text-muted-foreground">Escolha o percentual e toque em “Nova seção virtual” na árvore desejada.</p></section>
        <section className="rounded-xl border bg-card p-3 space-y-2"><div className="font-semibold">Filtros e relatório gerencial</div><div className="grid gap-2 sm:grid-cols-3"><label className="text-xs">Espécie<select className="mt-1 h-10 w-full rounded-md border bg-background px-2" value={especie} onChange={(e) => setEspecie(e.target.value)}><option value="todas">Todas</option>{especies.map((e) => <option key={e}>{e}</option>)}</select></label><label className="text-xs">AUTEX<input className="mt-1 h-10 w-full rounded-md border bg-background px-2" value={numero} disabled /></label><label className="text-xs">Percentual mínimo<input className="mt-1 h-10 w-full rounded-md border bg-background px-2" type="number" min="0" max="150" value={minPct} onChange={(e) => setMinPct(Number(e.target.value) || 0)} /></label></div><div className="text-xs text-muted-foreground">Totais separados: real {fmtM3(volumeReal)} · virtual {fmtM3(sugeridas.reduce((s, t) => s + t.volumeProjetado, 0))}</div><div className="grid grid-cols-2 gap-2"><Button variant="outline" disabled={gerando} onClick={() => void prepararArquivo("excel")}><FileSpreadsheet /> Excel</Button><Button variant="outline" disabled={gerando} onClick={() => void prepararArquivo("pdf")}><FileText /> PDF</Button></div>{!sugeridas.length && <p className="text-xs text-muted-foreground">{virtuais.length ? "Nenhuma seção nos filtros atuais. Confira espécie e percentual." : "Ainda não há seções virtuais. Abra Árvores e seções e toque em Nova seção virtual."}</p>}</section>
        <div className="rounded-xl border bg-card divide-y">{sugeridas.map((t) => <div key={t.id} className="p-3 flex gap-3"><input type="checkbox" className="mt-1 size-5 shrink-0" aria-label={`Selecionar árvore ${t.arvore} seção ${t.secao}`} checked={selecionadasVirtuais.has(chaveVirtual(t))} onChange={e => setSelecionadasVirtuais(s => { const n = new Set(s); if (e.target.checked) n.add(chaveVirtual(t)); else n.delete(chaveVirtual(t)); return n; })} /><div className="font-display text-xl font-bold">{t.arvore}-{t.secao}</div><div className="min-w-0 flex-1"><div className="font-semibold">{t.especie} <span className="text-amber-700">· VIRTUAL</span></div><div className="text-xs text-muted-foreground">AUTEX {t.autex} · meta {t.percentualProjetado}% · {fmtM3(t.volumeProjetado)} m³ · C {t.comprimento} m</div><div className="mt-1 flex flex-wrap items-center gap-1">{t.concluidaEm && <span className="rounded border px-2 py-1 text-xs font-semibold">Concluída em {new Date(t.concluidaEm).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}</span>}<span className="rounded border px-2 py-1 text-xs">{t.lancadaEm ? `Lançada no Sinaflor em ${new Date(t.lancadaEm).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}` : "Sinaflor pendente"}</span>{t.lancadaEm && podeConfirmar && <Button size="sm" variant="ghost" disabled={salvandoVirtual} onClick={() => void alterarLancamento([t], true)}>Desfazer confirmação</Button>}</div><div className="mt-2 text-xs">Diâmetros estimados: topo 1: {t.dTopo1} cm · topo 2: {t.dTopo2} cm · pé 1: {t.dPe1} cm · pé 2: {t.dPe2} cm</div>{!t.regraDiametros && !t.origemEstimativa && <p className="mt-1 text-xs text-amber-700 dark:text-yellow-300">Simulação anterior à nova regra: confira os diâmetros; ela não foi alterada automaticamente.</p>}</div><Button size="sm" variant="ghost" aria-label={`Remover sugestão ${t.secao}`} disabled={salvandoVirtual} onClick={() => void removerVirtual(t)}>Remover</Button></div>)}{!sugeridas.length && <div className="p-4 text-sm text-muted-foreground">Nenhuma seção virtual sugerida para estes filtros.</div>}</div>
        <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">As toras virtuais permanecem separadas do estoque físico, saldo ambiental e créditos florestais. Gerar um CSV não envia dados ao SINAFLOR.</p>
      </TabsContent>
      </Tabs>
      <Dialog open={!!cargaVirtual && cargaVirtual.empresa === empresa && cargaVirtual.autex === numero} onOpenChange={aberto => { if (!aberto) setCargaVirtual(null); }}><DialogContent className="sm:max-w-3xl max-h-[90dvh] overflow-y-auto"><DialogHeader><DialogTitle>Gerar Romaneio Simulado</DialogTitle><DialogDescription>Montagem de carga virtual para planejamento, sem registro de romaneio oficial.</DialogDescription></DialogHeader>{cargaVirtual && empresa === cargaVirtual.empresa && numero === cargaVirtual.autex && <RomaneioVirtualForm key={empresa + numero} empresa={empresa} autex={numero} toras={virtuais.filter(t => cargaVirtual.ids.includes(chaveVirtual(t)))} arvores={arvoresLocais} rotaPadrao={manejo?.rota_padrao ?? ""} aoConcluir={concluirSugestoesRomaneio} />}</DialogContent></Dialog>
      <Dialog open={!!csv} onOpenChange={aberto => { if (!aberto && !salvandoVirtual) setCsv(null); }}><DialogContent><DialogHeader><DialogTitle>CSV Sinaflor pronto</DialogTitle><DialogDescription>Deseja confirmar o lançamento destas {csv?.toras.length} seções no Sinaflor agora? Se confirmar, elas não entrarão nas próximas exportações de CSV.</DialogDescription></DialogHeader><p className="text-xs text-muted-foreground">A confirmação é manual e compartilhada com a empresa. O arquivo contém somente o lote selecionado ao gerar o CSV.</p><Button disabled={salvandoVirtual || !podeConfirmar} onClick={() => void concluirCsv(true)}>Sim, confirmar lançamento</Button><Button variant="outline" disabled={salvandoVirtual} onClick={() => void concluirCsv(false)}>Agora não (apenas baixar)</Button></DialogContent></Dialog>
      <Dialog open={!!arquivo} onOpenChange={(aberto) => { if (!aberto) setArquivo(null); }}><DialogContent><DialogHeader><DialogTitle>Arquivo pronto</DialogTitle><DialogDescription>{arquivo?.nome}</DialogDescription></DialogHeader>{arquivo && <Button onClick={() => void salvarArquivo(arquivo).catch(() => toast.error("Não foi possível salvar o arquivo. Confira as permissões de download e tente novamente."))}>Salvar ou compartilhar arquivo</Button>}</DialogContent></Dialog>
    </div>
  );
}
