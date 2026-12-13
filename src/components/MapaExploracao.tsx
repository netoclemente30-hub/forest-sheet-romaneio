import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Crosshair, Expand, MapPin, Navigation, Play, Square, TreePine, Tractor, Download } from "lucide-react";
import { arvoresQuery, torasQuery, rastrosQuery, type Arvore } from "@/lib/data";
import { ArrastoArvore } from "@/components/ArrastoArvore";
import { arrastosArvoresQuery } from "@/lib/arrasto-arvore";
import { situacaoArrasto } from "@/lib/arrasto";
import { useAuth } from "@/hooks/useAuth";
import { pode } from "@/lib/funcoes";
import { getEmpresaAtiva } from "@/lib/empresa";
import {
  aceitarPontoRastro,
  comprimentoRastro,
  coordenadaValida,
  distanciaMetros,
  validarAbateProximo,
  mesclarRastros,
  pontoDaArvore,
  projetarMapa,
  type Coordenada,
  type PontoRastro,
} from "@/lib/exploracao";
import {
  carregarRastroAtivo,
  guardarRastroAtivo,
  persistirArvoreLocal,
  persistirRastroLocal,
  salvarArvoreGPS,
  salvarRastro,
  MOTIVOS_NAO_ABATIDA,
  textoMotivo,
} from "@/lib/exploracao-salvar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { GeoPdfMapa } from "@/components/GeoPdfMapa";
import { MapaGpsZoom } from "@/components/MapaGpsZoom";
import { acoesProximasMapa, classificarInventarioMapa, filtrarArvoresMapa, type FiltroMapa } from "@/lib/mapa-campo";
import { empresaDaOperacao } from "@/lib/cadastros-empresa";
import { useFilaOffline } from "@/hooks/useFilaOffline";
import { projetarDados } from "@/lib/offline/projecao";
import { FiltrosArvoresMapa } from "@/components/FiltrosArvoresMapa";
import { arvoresProximas } from "@/lib/geopdf";
import { converterParaUTMSirgas2000, rumoGraus } from "@/lib/coordenadas-mapa";
import { gerarGpx, gerarKml } from "@/lib/trilhas-exportacao";
import { salvarArquivo } from "@/lib/arquivo";

function textoErroGps(codigo: number): string {
  if (codigo === 1) return "Permita o acesso à localização do aparelho para usar o mapa";
  if (codigo === 3) return "O GPS demorou para responder. Vá para um lugar aberto e tente novamente";
  return "GPS indisponível. Ative a localização do aparelho e tente novamente";
}

export function MapaExploracao({ autex, arvores: inventario, encerrado }: { autex: string; arvores: Arvore[]; encerrado: boolean }) {
  const qc = useQueryClient();
  const { empresaId, isSuperAdmin, session, papel } = useAuth();
  const podeAbater = pode(papel, "mapa_abater");
  const podeArrastar = pode(papel, "mapa_arrastar");
  const podeRastrear = pode(papel, "mapa_rastrear");
  const empresa = empresaDaOperacao(isSuperAdmin, empresaId, getEmpresaAtiva());
  const rastros = useQuery({ ...rastrosQuery(autex), enabled: !!autex });
  const toras = useQuery(torasQuery);
  const pendentes = useFilaOffline();
  const arvores = useMemo(() => projetarDados('arvores', inventario, pendentes.itens, empresa)
    .filter(a => a.empresa_id === empresa && a.autex === autex), [inventario, pendentes.itens, empresa, autex]);
  const torasLocais = useMemo(() => projetarDados('toras', toras.data ?? [], pendentes.itens, empresa), [toras.data, pendentes.itens, empresa]);
  const [filtroMapa, setFiltroMapa] = useState<FiltroMapa>('geral');
  const [buscaMapa, setBuscaMapa] = useState('');
  const classificadas = useMemo(() => classificarInventarioMapa(arvores, torasLocais, empresa, autex, encerrado), [arvores, torasLocais, empresa, autex, encerrado]);
  const gruposMapa = useMemo(() => new Map(classificadas.map(t => [t.arvore.id, t.grupo])), [classificadas]);
  const resultadoMapa = useMemo(() => filtrarArvoresMapa(classificadas, filtroMapa, buscaMapa), [classificadas, filtroMapa, buscaMapa]);
  const arvoresVisiveis = useMemo(() => resultadoMapa.visiveis.map(t => t.arvore), [resultadoMapa]);
  const barraFiltros = <FiltrosArvoresMapa itens={classificadas} filtro={filtroMapa} busca={buscaMapa} ocultas={resultadoMapa.ocultas.length} onFiltro={setFiltroMapa} onBusca={setBuscaMapa} />;
  const arrastosArvores = useQuery({ ...arrastosArvoresQuery(empresa ?? "", autex), enabled: !!empresa && podeArrastar });
  const [atual, setAtual] = useState<Coordenada | null>(null);
  const [pontosAtivos, setPontosAtivos] = useState<PontoRastro[]>([]);
  const [sessaoId, setSessaoId] = useState("");
  const [rastreando, setRastreando] = useState(false);
  const [statusGps, setStatusGps] = useState("O rastreio funciona sem internet usando o GPS do aparelho");
  const [selecionada, setSelecionada] = useState("");
  const [alvoNavegacao, setAlvoNavegacao] = useState<Arvore | null>(null);
  const [editando, setEditando] = useState<Arvore | null>(null);
  const [posicaoEdicao, setPosicaoEdicao] = useState<Coordenada | null>(null);
  const [gpsCapturadoNoLocal, setGpsCapturadoNoLocal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [capturando, setCapturando] = useState(false);
  const [raio, setRaio] = useState(50);
  const [telaCheia, setTelaCheia] = useState(false);
  const [mapaExibido, setMapaExibido] = useState<"gps" | "geopdf">("gps");
  const carregou = useRef("");

  useEffect(() => {
    if (!empresa) return;
    const chave = `${empresa}:${autex}`;
    if (carregou.current === chave) return;
    carregou.current = chave;
    void carregarRastroAtivo(empresa, autex).then((pontos) => {
      if (!pontos.length) return;
      setPontosAtivos(pontos);
      setSessaoId(pontos[0]?.sessao_id ?? crypto.randomUUID());
      setRastreando(!encerrado);
      setStatusGps(encerrado ? "Há um rastro interrompido neste aparelho; encerre-o para guardar" : "Rastreio anterior retomado");
    });
  }, [empresa, autex, encerrado]);

  useEffect(() => {
    if (!rastreando || !empresa || encerrado || !sessaoId) return;
    if (!navigator.geolocation) {
      setStatusGps("Este aparelho não oferece GPS pelo navegador");
      return;
    }
    const watch = navigator.geolocation.watchPosition(
      (p) => {
        const coordenada: Coordenada = {
          lat: p.coords.latitude,
          lng: p.coords.longitude,
          precisao: p.coords.accuracy,
          capturado_em: new Date(p.timestamp).toISOString(),
        };
        setAtual(coordenada);
        setStatusGps(`GPS ativo · precisão de ${Math.round(p.coords.accuracy)} m`);
        setPontosAtivos((anteriores) => {
          const ultimo = anteriores.at(-1);
          if (!aceitarPontoRastro(ultimo, coordenada)) return anteriores;
          return [...anteriores, {
            id: crypto.randomUUID(),
            empresa_id: empresa,
            autex,
            sessao_id: sessaoId,
            lat: coordenada.lat,
            lng: coordenada.lng,
            precisao: coordenada.precisao ?? null,
            capturado_em: coordenada.capturado_em ?? new Date().toISOString(),
            user_id: session?.user.id ?? null,
          }];
        });
      },
      (erro) => setStatusGps(textoErroGps(erro.code)),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(watch);
  }, [rastreando, empresa, autex, encerrado, sessaoId, session?.user.id]);

  useEffect(() => {
    if (rastreando || encerrado || typeof navigator === "undefined" || !navigator.geolocation) return;
    const watch = navigator.geolocation.watchPosition(
      (p) => { setAtual({ lat: p.coords.latitude, lng: p.coords.longitude, precisao: p.coords.accuracy, capturado_em: new Date(p.timestamp).toISOString() }); setStatusGps(`GPS ativo · precisão de ${Math.round(p.coords.accuracy)} m`); },
      (erro) => setStatusGps(textoErroGps(erro.code)),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(watch);
  }, [rastreando, encerrado]);

  useEffect(() => {
    if (rastreando && empresa && pontosAtivos.length) void guardarRastroAtivo(empresa, autex, pontosAtivos);
  }, [rastreando, empresa, autex, pontosAtivos]);

  useEffect(() => {
    if (!telaCheia) return;
    const anterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const sair = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTelaCheia(false);
    };
    window.addEventListener("keydown", sair);
    return () => {
      document.body.style.overflow = anterior;
      window.removeEventListener("keydown", sair);
    };
  }, [telaCheia]);

  const localizadas = useMemo(() => arvores.filter((a) => pontoDaArvore(a)), [arvores]);
  const abatidas = useMemo(() => arvores.filter((a) => gruposMapa.get(a.id) === "abatidas"), [arvores, gruposMapa]);
  const todosPontos = useMemo(() => mesclarRastros<PontoRastro>(rastros.data ?? [], pontosAtivos), [rastros.data, pontosAtivos]);
  const distanciaAtiva = comprimentoRastro(pontosAtivos);
  const proximas = useMemo(() => arvoresProximas(arvoresVisiveis, atual, raio), [arvoresVisiveis, atual, raio]);
  const proximasArrasto = useMemo(() => {
    if (!empresa || !atual || (atual.precisao != null && atual.precisao > 100)) return [];
    return arvoresVisiveis.flatMap((a) => {
      if (a.latitude == null || a.longitude == null) return [];
      if ((arrastosArvores.data ?? []).some((item) =>
        item.empresa_id === empresa && item.autex === a.autex && item.arvore === a.numero)) return [];
      const distancia = distanciaMetros(atual, { lat: Number(a.latitude), lng: Number(a.longitude) });
      return distancia <= raio ? [{ arvore: a, distancia, pendentes: situacaoArrasto(a, empresa, torasLocais).disponiveis.length }] : [];
    }).sort((a, b) => a.distancia - b.distancia);
  }, [arvoresVisiveis, atual, empresa, raio, torasLocais, arrastosArvores.data]);

  const projecao = useMemo(() => {
    const pontos = [
      ...localizadas.flatMap((a) => { const p = pontoDaArvore(a); return p ? [p] : []; }),
      ...todosPontos.map((p) => ({ id: p.id, lat: p.lat, lng: p.lng })),
      ...(atual ? [{ id: "posicao-atual", lat: atual.lat, lng: atual.lng }] : []),
    ];
    return new Map(projetarMapa(pontos).map((p) => [p.ponto.id, p]));
  }, [localizadas, todosPontos, atual]);

  const acoesProximas = useMemo(() =>
    acoesProximasMapa(arvoresVisiveis, atual, podeAbater && !encerrado, podeArrastar && !encerrado,
      arrastosArvores.data ?? [], empresa),
    [arvoresVisiveis, atual, podeAbater, podeArrastar, encerrado, arrastosArvores.data, empresa]);

  const pontosArvores = useMemo(() => arvoresVisiveis.flatMap((a) => {
    const p = projecao.get(a.id);
    return p ? [{ arvore: a, x: p.x, y: p.y }] : [];
  }), [arvoresVisiveis, projecao]);
  const posicaoMapa = atual ? projecao.get("posicao-atual") ?? null : null;
  const pontoAlvoMapa = alvoNavegacao ? projecao.get(alvoNavegacao.id) ?? null : null;
  const utmAtual = atual ? converterParaUTMSirgas2000(atual) : null;
  const distanciaAlvo = atual && alvoNavegacao?.latitude != null && alvoNavegacao.longitude != null
    ? distanciaMetros(atual, { lat: Number(alvoNavegacao.latitude), lng: Number(alvoNavegacao.longitude) }) : null;
  const rumoAlvo = atual && alvoNavegacao?.latitude != null && alvoNavegacao.longitude != null
    ? rumoGraus(atual, { lat: Number(alvoNavegacao.latitude), lng: Number(alvoNavegacao.longitude) }) : null;

  const percursos = useMemo(() => {
    const grupos = new Map<string, PontoRastro[]>();
    for (const ponto of todosPontos) {
      const chave = ponto.sessao_id ?? "antigo";
      grupos.set(chave, [...(grupos.get(chave) ?? []), ponto]);
    }
    return [...grupos.values()].map((pontos) => pontos.flatMap((p) => { const tela = projecao.get(p.id); return tela ? [`${tela.x},${tela.y}`] : []; }).join(" ")).filter((p) => p.includes(" "));
  }, [todosPontos, projecao]);

  function iniciarRastreio() {
    if (!podeRastrear) { toast.error("Seu cargo não pode gravar rastros"); return; }
    if (!empresa) { toast.error("Aguarde carregar a empresa"); return; }
    if (!navigator.geolocation) { toast.error("Este aparelho não oferece GPS pelo navegador"); return; }
    setSessaoId(crypto.randomUUID());
    setPontosAtivos([]);
    setAtual(null);
    setRastreando(true);
    setStatusGps("Procurando sinal de GPS…");
  }

  async function encerrarRastreio() {
    if (!podeRastrear || !empresa || busy) return;
    setRastreando(false);
    if (!pontosAtivos.length) {
      await guardarRastroAtivo(empresa, autex, []);
      toast.error("Nenhum ponto foi capturado; tente novamente em área aberta");
      return;
    }
    setBusy(true);
    try {
      const resultado = await salvarRastro({ empresa, autex, pontos: pontosAtivos });
      const atualizados = await persistirRastroLocal(rastros.data ?? [], autex, pontosAtivos);
      qc.setQueryData(rastrosQuery(autex).queryKey, atualizados);
      await guardarRastroAtivo(empresa, autex, []);
      setPontosAtivos([]);
      setSessaoId("");
      setStatusGps(resultado.offline ? "Rastro guardado no aparelho; será enviado quando conectar" : "Rastro salvo e compartilhado com a empresa");
      toast.success(resultado.offline ? "Rastro salvo offline" : "Rastro salvo");
      if (!resultado.offline) await qc.invalidateQueries({ queryKey: rastrosQuery(autex).queryKey });
    } catch (error) {
      setRastreando(true);
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar o rastro");
    } finally {
      setBusy(false);
    }
  }

  function abrirArvore(a: Arvore, posicao?: Coordenada) {
    setGpsCapturadoNoLocal(false);
    setEditando(a);
    setPosicaoEdicao(posicao ?? (a.latitude != null && a.longitude != null ? { lat: Number(a.latitude), lng: Number(a.longitude), precisao: a.gps_precisao == null ? null : Number(a.gps_precisao) } : null));
  }

  function capturarPosicao() {
    if (!navigator.geolocation) { toast.error("Este aparelho não oferece GPS pelo navegador"); return; }
    setCapturando(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setPosicaoEdicao({ lat: p.coords.latitude, lng: p.coords.longitude, precisao: p.coords.accuracy, capturado_em: new Date(p.timestamp).toISOString() });
        setGpsCapturadoNoLocal(true);
        setCapturando(false);
      },
      (erro) => { setCapturando(false); toast.error(textoErroGps(erro.code)); },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
    );
  }

  async function registrarArvore(abatida: boolean | null, motivo?: string | null) {
    if (!podeAbater) { toast.error("Seu cargo não pode alterar a situação da árvore"); return; }
    if (!editando || !empresa || !posicaoEdicao || busy) return;
    if (motivo && !window.confirm(`Confirmar que a árvore ${editando.numero} NÃO foi abatida? Motivo: ${textoMotivo(motivo)}`)) return;
    if (!coordenadaValida(posicaoEdicao.lat, posicaoEdicao.lng)) { toast.error("Posição GPS inválida"); return; }
    if (abatida === true) {
      const mensagem = gpsCapturadoNoLocal ? validarAbateProximo(editando, posicaoEdicao) : "Capture o GPS no local antes de abater.";
      if (mensagem) { toast.error(mensagem); return; }
    }
    if (abatida === true && !window.confirm(`Confirmar que a árvore ${editando.numero} foi abatida nesta posição?`)) return;
    if (abatida === false && !window.confirm(`Desfazer o abatimento da árvore ${editando.numero}? A localização será mantida.`)) return;
    setBusy(true);
    try {
      const resultado = await salvarArvoreGPS({ arvore: editando, empresa, posicao: posicaoEdicao, abatida, ...(motivo !== undefined ? { motivoNaoAbatida: motivo } : {}) });
      const atualizadas = await persistirArvoreLocal(qc.getQueryData<Arvore[]>(arvoresQuery.queryKey) ?? arvores, editando.id, resultado.op.dados);
      qc.setQueryData(arvoresQuery.queryKey, atualizadas);
      const nova = { ...editando, ...resultado.op.dados };
      setEditando(nova);
      setSelecionada(nova.id);
      toast.success(resultado.offline ? "Registro salvo offline" : motivo ? "Não abatida registrada" : motivo === null ? "Motivo removido" : abatida === true ? "Árvore abatida registrada" : abatida === false ? "Abatimento desfeito" : "Localização salva");
      if (!resultado.offline) await qc.invalidateQueries({ queryKey: arvoresQuery.queryKey });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar a árvore");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-lg border bg-card p-2"><div className="text-xs text-muted-foreground">Localizadas</div><div className="font-display text-xl font-bold">{localizadas.length}/{arvores.length}</div></div>
        <div className="rounded-lg border bg-card p-2"><div className="text-xs text-muted-foreground">Abatidas</div><div className="font-display text-xl font-bold">{abatidas.length}</div></div>
        <div className="rounded-lg border bg-card p-2"><div className="text-xs text-muted-foreground">Percurso atual</div><div className="font-display text-xl font-bold">{Math.round(distanciaAtiva)} m</div></div>
      </div>

      {barraFiltros}
      <p role="status" className="text-xs text-muted-foreground">{arvoresVisiveis.length} árvore(s) no filtro · {arvoresVisiveis.filter(a => !pontoDaArvore(a)).length} sem coordenadas. As cores usam os dados salvos neste aparelho.</p>
      {(toras.isError || pendentes.erro) && <p role="alert" className="text-sm text-destructive">Não foi possível carregar todos os lançamentos. A classificação pode estar incompleta.</p>}
      {alvoNavegacao && <section className="rounded-lg border bg-card p-3" aria-label="Navegação até árvore">
        <div className="flex items-start gap-3"><Navigation className="mt-1 size-5 shrink-0 text-primary" /><div className="min-w-0 flex-1">
          <p className="font-semibold">Alvo: árvore {alvoNavegacao.numero} · {alvoNavegacao.nome_vulgar}</p>
          {!atual ? <p role="status" className="text-sm text-muted-foreground">GPS indisponível. Ative a localização para calcular distância e rumo.</p> : <p className="text-sm">{distanciaAlvo == null ? "Sem coordenadas cadastradas para esta árvore" : `${Math.round(distanciaAlvo)} m`} {rumoAlvo != null && `· rumo ${Math.round(rumoAlvo)}°`}</p>}
          {atual && utmAtual && <p className="text-xs text-muted-foreground">GPS {atual.lat.toFixed(6)}, {atual.lng.toFixed(6)} · UTM ${utmAtual.zona}${utmAtual.hemisferio} {Math.round(utmAtual.leste)} E, {Math.round(utmAtual.norte)} N · precisão ${atual.precisao == null ? "—" : `${Math.round(atual.precisao)} m`}</p>}
        </div><Button type="button" size="sm" variant="outline" onClick={() => setAlvoNavegacao(null)}>Encerrar</Button></div>
      </section>}
      <GeoPdfMapa podeVincular={podeAbater} autex={autex} arvores={arvoresVisiveis} grupos={gruposMapa} atual={atual} rastros={todosPontos} encerrado={encerrado} onArvore={abrirArvore} />

      {!encerrado && <section className="space-y-2" aria-label="Árvores próximas ao GPS">
        <div className="flex items-center justify-between gap-2"><h2 className="font-semibold">Árvores próximas</h2><select aria-label="Distância das árvores próximas" value={raio} onChange={(e) => setRaio(Number(e.target.value))} className="h-9 rounded-md border bg-background px-2 text-sm">{[25, 50, 100, 200].map((n) => <option key={n} value={n}>{n} m</option>)}</select></div>
        {!atual ? <p className="text-sm text-muted-foreground">Aguardando posição GPS.</p> : atual.precisao != null && atual.precisao > 100 ? <p className="text-sm text-destructive">GPS impreciso; aguarde melhorar o sinal.</p> : !proximas.length ? <p className="text-sm text-muted-foreground">Nenhuma árvore em pé com posição registrada a até {raio} m.</p> : <div className="divide-y">{proximas.slice(0, 10).map(({ arvore, distancia }) => <div key={arvore.id} className="flex items-center gap-2 py-2"><TreePine className="size-5 shrink-0 text-primary" /><div className="min-w-0 flex-1"><div className="break-words text-sm font-semibold">Árvore {arvore.numero} · {arvore.nome_vulgar}</div><div className="text-xs text-muted-foreground">{Math.round(distancia)} m · Picada {arvore.picada ?? "—"}</div></div><Button size="sm" variant="outline" onClick={() => abrirArvore(arvore)}>Selecionar</Button></div>)}</div>}
      </section>}

      {!encerrado && podeArrastar && proximasArrasto.length > 0 && (
        <section className="space-y-2 rounded-xl border bg-card p-3" aria-label="Árvores próximas para arrasto">
          <h2 className="font-semibold">🚜 Arrasto próximo · árvores do mapa</h2>
          <p className="text-xs text-muted-foreground">Toque na árvore para registrar o arrasto inteiro, mesmo sem toras traçadas ou abate sincronizado.</p>
          <div className="divide-y">
            {proximasArrasto.slice(0, 10).map(({ arvore, distancia, pendentes }) => (
              <div key={arvore.id} className="flex items-center gap-2 py-2">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-sm">Árvore {arvore.numero} · {arvore.nome_vulgar}</p>
                  <p className="text-xs text-muted-foreground">
                    {arvore.abatida_em ? "Abate registrado" : "Abate ainda não sincronizado"} · {pendentes} toras já traçadas · {Math.round(distancia)} m
                  </p>
                </div>
                <Button size="sm" variant="outline" onClick={() => abrirArvore(arvore)}>Arrasto</Button>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>Mapa GPS offline · norte para cima</span>
          <Button type="button" variant="outline" className="min-h-11"
            aria-label="Abrir mapa em tela inteira" onClick={() => { setMapaExibido("gps"); setTelaCheia(true); }}>
            <Expand className="size-4" /> Abrir mapa
          </Button>
        </div>
        <MapaGpsZoom autex={autex} grupos={gruposMapa} arvores={pontosArvores} percursos={percursos}
          atual={posicaoMapa} alvo={alvoNavegacao?.id ?? null} alvoPosicao={pontoAlvoMapa} aoSelecionar={abrirArvore} />
      </div>

      {telaCheia && (
        <div role="dialog" aria-modal="true" aria-label="Mapa em tela inteira"
          className="fixed inset-0 z-40 flex flex-col overflow-hidden bg-background"
          style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}>
          <header className="flex shrink-0 items-center gap-2 border-b bg-card px-2 py-2">
            <Button type="button" variant="ghost" className="min-h-11"
              aria-label="Voltar do mapa" onClick={() => setTelaCheia(false)}>
              <ArrowLeft className="size-5" /> Voltar
            </Button>
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-sm font-bold">Mapa da exploração</h2>
              <p className="truncate text-xs text-muted-foreground">AUTEX {autex}</p>
            </div>
            <div className="flex gap-1">
              <Button size="sm" variant={mapaExibido === "gps" ? "default" : "outline"}
                onClick={() => setMapaExibido("gps")}>GPS</Button>
              <Button size="sm" variant={mapaExibido === "geopdf" ? "default" : "outline"}
                onClick={() => setMapaExibido("geopdf")}>GeoPDF</Button>
            </div>
          </header>
          {barraFiltros}
          {mapaExibido === "gps" ? (
            <MapaGpsZoom autex={autex} grupos={gruposMapa} arvores={pontosArvores} percursos={percursos}
                atual={posicaoMapa} alvo={alvoNavegacao?.id ?? null} alvoPosicao={pontoAlvoMapa} aoSelecionar={abrirArvore} telaCheia />
          ) : (
            <div className="min-h-0 flex-1 overflow-y-auto p-2">
              <GeoPdfMapa autex={autex} arvores={arvoresVisiveis} grupos={gruposMapa} atual={atual}
                rastros={todosPontos} encerrado={encerrado}
                podeVincular={podeAbater} onArvore={abrirArvore} telaCheia />
            </div>
          )}
          <section aria-label="Ações próximas ao GPS" className="max-h-[33dvh] shrink-0 overflow-y-auto border-t bg-card p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Árvores perto de você</h3>
              <span className="text-xs text-muted-foreground">Operações em até 100 m, com GPS válido</span>
            </div>
            {!atual ? <p className="text-sm text-muted-foreground">Aguardando GPS do aparelho. Ative a localização.</p> :
              !acoesProximas.length ? (
                <p className="text-sm text-muted-foreground">
                  Nenhum abate ou arrasto disponível perto de você. Aproxime-se da árvore,
                  aguarde um GPS preciso e atualizado, ou toque numa árvore para consultar.
                </p>
              ) : (
                <div className="space-y-2">
                  {acoesProximas.slice(0, 8).map(({ arvore, distancia, acao }) => (
                    <div key={arvore.id + ":" + acao} className="flex items-center gap-2 rounded-md border p-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">Árvore {arvore.numero} · {arvore.nome_vulgar}</p>
                        <p className="text-xs text-muted-foreground">A {Math.round(distancia)} m · Picada {arvore.picada ?? "—"}</p>
                      </div>
                      <Button type="button" size="sm" variant={acao === "abater" ? "destructive" : "default"}
                        className="min-h-11" onClick={() => abrirArvore(arvore)}>
                        {acao === "arrastar" ? <Tractor className="size-4" /> : <TreePine className="size-4" />}
                        {acao === "arrastar" ? "Arrasto" : "Abater"}
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            <p role="status" className="mt-2 text-xs text-muted-foreground">{statusGps}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Aproximar-se não grava ações. Confira a plaqueta e confirme o GPS na ficha.
            </p>
          </section>
        </div>
      )}

      <div role="status" className="rounded-lg bg-secondary px-3 py-2 text-sm">{statusGps}{atual && <div className="mt-1 text-xs">Lat {atual.lat.toFixed(6)} · Lon {atual.lng.toFixed(6)}{utmAtual && ` · UTM SIRGAS 2000 ${utmAtual.zona}${utmAtual.hemisferio} ${Math.round(utmAtual.leste)} E / ${Math.round(utmAtual.norte)} N`} · Precisão {atual.precisao == null ? "—" : `${Math.round(atual.precisao)} m`}</div>}</div>
      {podeRastrear && (rastreando || pontosAtivos.length) ? (
        <Button className="w-full" variant="secondary" disabled={busy} onClick={encerrarRastreio}><Square /> {busy ? "Salvando rastro…" : `Encerrar e salvar rastro (${pontosAtivos.length} pontos)`}</Button>
      ) : !encerrado && podeRastrear ? (
        <Button className="w-full" onClick={iniciarRastreio}><Play /> Iniciar rastreio GPS</Button>
      ) : null}
      <p className="text-xs text-muted-foreground">Durante o rastreio, mantenha o aplicativo aberto e a tela ligada. O GPS continua funcionando sem sinal de celular.</p>
      <div className="flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" disabled={!todosPontos.length} onClick={() => void salvarArquivo({ blob: gerarGpx(todosPontos, `AUTEX ${autex}`), nome: `rastro_${autex}.gpx` })}><Download />Exportar GPX</Button><Button type="button" size="sm" variant="outline" disabled={!todosPontos.length} onClick={() => void salvarArquivo({ blob: gerarKml(todosPontos, `AUTEX ${autex}`), nome: `rastro_${autex}.kml` })}><Download />Exportar KML</Button></div>

      {!encerrado && <section className="space-y-3 rounded-xl border bg-card p-3">
        <div><h2 className="text-xl font-bold">Localizar ou registrar abatimento</h2><p className="text-sm text-muted-foreground">Escolha uma árvore da ficha e confirme a posição no local.</p></div>
        <div className="flex gap-2">
          <select aria-label="Árvore para localizar" className="h-10 min-w-0 flex-1 rounded-md border bg-background px-3 text-sm" value={selecionada} onChange={(e) => setSelecionada(e.target.value)}>
            <option value="">Selecione número ou espécie</option>
            {[...arvores].sort((a, b) => a.numero - b.numero).map((a) => <option key={a.id} value={a.id}>{a.numero} · {a.nome_vulgar}{a.abatida_em ? " · abatida" : a.latitude != null ? " · localizada" : ""}</option>)}
          </select>
          <Button aria-label="Abrir registro da árvore" disabled={!selecionada} onClick={() => { const a = arvores.find((x) => x.id === selecionada); if (a) abrirArvore(a); }}><MapPin /></Button>
        </div>
      </section>}

      {arvores.some((a) => a.latitude == null) && <section className="rounded-xl border bg-card">
        <div className="border-b p-3"><h2 className="font-semibold">Árvores da ficha ainda sem posição</h2><p className="text-xs text-muted-foreground">A ficha continua vinculada; registre a posição ao encontrar cada árvore.</p></div>
        <div className="divide-y">
          {arvores.filter((a) => a.latitude == null).slice(0, 12).map((a) => <div key={a.id} className="flex items-center gap-3 p-3"><TreePine className="size-5 shrink-0 text-primary" /><div className="min-w-0 flex-1"><div className="font-semibold">Árvore {a.numero} · {a.nome_vulgar}</div><div className="text-xs text-muted-foreground">Picada {a.picada ?? "—"}</div></div>{!encerrado && <Button size="sm" variant="outline" onClick={() => abrirArvore(a)}><Crosshair /> GPS</Button>}</div>)}
        </div>
        {arvores.filter((a) => a.latitude == null).length > 12 && <div className="p-3 text-xs text-muted-foreground">Use a seleção acima para localizar as demais {arvores.filter((a) => a.latitude == null).length - 12} árvores.</div>}
      </section>}

      <Dialog open={!!editando} onOpenChange={(open) => { if (!open && !busy) setEditando(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Árvore {editando?.numero} · {editando?.nome_vulgar}</DialogTitle>
            <DialogDescription>AUTEX {autex} · Picada {editando?.picada ?? "—"}</DialogDescription>
          </DialogHeader>
          {editando && <div className="space-y-4">
            <Button type="button" variant="outline" className="w-full" disabled={editando.latitude == null || editando.longitude == null} onClick={() => { setAlvoNavegacao(editando); setEditando(null); }}><Navigation /> Definir como alvo de navegação</Button>
            {editando.nao_abatida_motivo && <div className="rounded-lg border border-destructive px-3 py-2 text-sm font-semibold text-destructive">Não abatida · {textoMotivo(editando.nao_abatida_motivo)}</div>}
            {editando.abatida_em && <div className="rounded-lg bg-destructive px-3 py-2 text-sm font-semibold text-destructive-foreground">Abatida em {new Date(editando.abatida_em).toLocaleString("pt-BR")}</div>}
            <div className="rounded-lg bg-secondary p-3 text-sm">
              {posicaoEdicao ? <><div className="font-semibold">Posição para salvar</div><div>{posicaoEdicao.lat.toFixed(7)}, {posicaoEdicao.lng.toFixed(7)}</div><div className="text-xs text-muted-foreground">Precisão: {posicaoEdicao.precisao == null ? "não informada" : `${Math.round(posicaoEdicao.precisao)} m`}</div></> : "Esta árvore ainda não tem posição. Fique junto dela e capture o GPS."}
            </div>
            {!encerrado && podeAbater && <>
              <Button variant="outline" className="w-full" disabled={capturando || busy} onClick={capturarPosicao}><Crosshair /> {capturando ? "Capturando GPS…" : posicaoEdicao ? "Atualizar com minha posição" : "Capturar minha posição"}</Button>
              <Button className="w-full" disabled={!posicaoEdicao || busy} onClick={() => registrarArvore(null)}><MapPin /> {busy ? "Salvando…" : "Salvar localização"}</Button>
              {!editando.abatida_em && <p className="text-xs text-muted-foreground">Para abater, capture sua posição GPS atual e esteja a até 100 m da árvore cadastrada.</p>}
              {editando.abatida_em ? <Button variant="outline" className="w-full" disabled={!posicaoEdicao || busy} onClick={() => registrarArvore(false)}>Desfazer abatimento</Button> : <Button variant="destructive" className="w-full" disabled={!gpsCapturadoNoLocal || !posicaoEdicao || busy} onClick={() => registrarArvore(true)}><TreePine /> Abater árvore</Button>}
              {!editando.abatida_em && <div className="space-y-2 rounded-lg border p-3">
                <div className="text-sm font-semibold">Não abatida · declare o motivo</div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">{MOTIVOS_NAO_ABATIDA.map((m) => <Button key={m.valor} variant={editando.nao_abatida_motivo === m.valor ? "default" : "outline"} disabled={!posicaoEdicao || busy} onClick={() => registrarArvore(null, m.valor)}>{m.label}</Button>)}</div>
                {editando.nao_abatida_motivo && <Button variant="ghost" size="sm" className="w-full" disabled={!posicaoEdicao || busy} onClick={() => registrarArvore(null, null)}>Remover motivo</Button>}
              </div>}
            </>}
            {!encerrado && podeArrastar && empresa && (
              <ArrastoArvore arvore={editando} empresa={empresa} encerrado={encerrado} />
            )}
            {encerrado && <p className="text-sm text-muted-foreground">Manejo encerrado: o mapa e os registros ficam disponíveis para consulta.</p>}
          </div>}
        </DialogContent>
      </Dialog>
    </div>
  );
}
