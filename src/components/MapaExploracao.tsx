import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Camera, Crosshair, Expand, MapPin, Navigation, Pause, Play, Square, TreePine, Tractor, Download, Search, Wifi, WifiOff } from "lucide-react";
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
import { MapaBaseLeaflet } from "@/components/MapaBaseLeaflet";
import { acoesProximasMapa, classificarInventarioMapa, filtrarArvoresMapa, type FiltroMapa } from "@/lib/mapa-campo";
import { empresaDaOperacao } from "@/lib/cadastros-empresa";
import { useFilaOffline } from "@/hooks/useFilaOffline";
import { projetarDados } from "@/lib/offline/projecao";
import { FiltrosArvoresMapa } from "@/components/FiltrosArvoresMapa";
import { arvoresProximas } from "@/lib/geopdf";
import { converterParaUTMSirgas2000, rumoGraus } from "@/lib/coordenadas-mapa";
import { gerarGpx, gerarKml } from "@/lib/trilhas-exportacao";
import { salvarArquivo } from "@/lib/arquivo";
import { guardarFotoLocal, listarFotosAutex, type FotoGeorreferenciada } from "@/lib/campo-local";
import { gerarKmzComFotos, gerarZipFotosExif } from "@/lib/exportacao-fotos";
import { criarFotoMarcada } from "@/lib/foto-marcada";
import { rotularRastros } from "@/lib/rotulos-rastro";
import { listarExplanadas } from "@/lib/explanadas";
import { baixarMapaPdf, mapaPdfQuery } from "@/lib/mapa-pdf";

function textoErroGps(codigo: number): string {
  if (codigo === 1) return "Permita o acesso à localização do aparelho para usar o mapa";
  if (codigo === 3) return "O GPS demorou para responder. Vá para um lugar aberto e tente novamente";
  return "GPS indisponível. Ative a localização do aparelho e tente novamente";
}

function MiniaturaFotoCampo({ foto, rastro }: { foto: FotoGeorreferenciada; rastro: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const nova = URL.createObjectURL(foto.blobMarcado ?? foto.blob);
    setUrl(nova);
    return () => URL.revokeObjectURL(nova);
  }, [foto.blobMarcado, foto.blob]);
  return <figure className="min-w-0 space-y-1">
    {url && <img src={url} alt={`${rastro} · foto com coordenadas ${foto.lat.toFixed(6)}, ${foto.lng.toFixed(6)}`} className="aspect-square w-full rounded-md object-cover" />}
    <figcaption className="text-xs text-muted-foreground">{rastro} · {foto.lat.toFixed(5)}, {foto.lng.toFixed(5)}{foto.precisao == null ? "" : ` · ±${Math.round(foto.precisao)} m`}</figcaption>
  </figure>;
}

export function MapaExploracao({ autex, arvores: inventario, encerrado }: { autex: string; arvores: Arvore[]; encerrado: boolean }) {
  const qc = useQueryClient();
  const { empresaId, isSuperAdmin, session, papel } = useAuth();
  const podeAbater = pode(papel, "mapa_abater");
  const podeArrastar = pode(papel, "mapa_arrastar");
  const podeRastrear = pode(papel, "mapa_rastrear");
  const empresa = empresaDaOperacao(isSuperAdmin, empresaId, getEmpresaAtiva());
  const rastros = useQuery({ ...rastrosQuery(autex), enabled: !!autex });
  const mapaPdf = useQuery({ ...mapaPdfQuery(autex), enabled: !!autex });
  const explanadas = useQuery({ queryKey: ["explanadas", empresa, autex], queryFn: () => listarExplanadas(empresa ?? "", autex), enabled: !!empresa && !!autex });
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
  const [fotosRastro, setFotosRastro] = useState<FotoGeorreferenciada[]>([]);
  const inputFoto = useRef<HTMLInputElement>(null);
  const fotoPendente = useRef<{ coordenada: Coordenada; rastroId: string } | null>(null);
  const [baixandoMapaOffline, setBaixandoMapaOffline] = useState(false);
  const [raio, setRaio] = useState(50);
  const [telaCheia, setTelaCheia] = useState(false);
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const [arvoreSelecionadaMapa, setArvoreSelecionadaMapa] = useState<Arvore | null>(null);
  const [online, setOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine);
  const [acompanharGps, setAcompanharGps] = useState(false);
  const [mapaExibido, setMapaExibido] = useState<"gps" | "geopdf" | "base">("gps");
  const carregou = useRef("");

  useEffect(() => {
    const conectado = () => setOnline(true);
    const desconectado = () => setOnline(false);
    window.addEventListener("online", conectado);
    window.addEventListener("offline", desconectado);
    return () => { window.removeEventListener("online", conectado); window.removeEventListener("offline", desconectado); };
  }, []);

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
  const pontosDaEmpresa = useMemo(() => todosPontos.filter((p) => !!empresa && p.empresa_id === empresa && p.autex === autex), [todosPontos, empresa, autex]);
  useEffect(() => {
    if (!empresa) { setFotosRastro([]); return; }
    let vigente = true;
    void listarFotosAutex(empresa, autex).then(async (fotos) => {
      const rotulos = rotularRastros(pontosDaEmpresa);
      const fotosComMarca: FotoGeorreferenciada[] = [];
      for (const [indice, foto] of fotos.entries()) {
        if (foto.blobMarcado) { fotosComMarca.push(foto); continue; }
        const nomeRastro = rotulos.find((r) => r.id === foto.rastroId)?.nome ?? `Rastro ${rotulos.length + indice + 1}`;
        try {
          const atualizada = { ...foto, blobMarcado: await criarFotoMarcada(foto, nomeRastro) };
          await guardarFotoLocal(atualizada);
          fotosComMarca.push(atualizada);
        } catch { fotosComMarca.push(foto); }
      }
      if (vigente) setFotosRastro(fotosComMarca);
    }).catch(() => { if (vigente) toast.error("Não foi possível abrir as fotos locais desta AUTEX."); });
    return () => { vigente = false; };
  }, [empresa, autex, pontosDaEmpresa]);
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
      ...pontosDaEmpresa.map((p) => ({ id: p.id, lat: p.lat, lng: p.lng })),
      ...(atual ? [{ id: "posicao-atual", lat: atual.lat, lng: atual.lng }] : []),
    ];
    return new Map(projetarMapa(pontos).map((p) => [p.ponto.id, p]));
  }, [localizadas, pontosDaEmpresa, atual]);

  const acoesProximas = useMemo(() =>
    acoesProximasMapa(arvoresVisiveis, atual, podeAbater && !encerrado, podeArrastar && !encerrado,
      arrastosArvores.data ?? [], empresa),
    [arvoresVisiveis, atual, podeAbater, podeArrastar, encerrado, arrastosArvores.data, empresa]);
  const acaoProxima = acoesProximas[0];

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
    return rotularRastros(pontosDaEmpresa).map((rastro) => {
      const pontos = rastro.pontos.flatMap((p) => { const tela = projecao.get(p.id); return tela ? [`${tela.x},${tela.y}`] : []; });
      const primeiro = pontos[0]?.split(",").map(Number);
      return { id: rastro.id, nome: rastro.nome, pontos: pontos.join(" "), inicio: primeiro ? { x: primeiro[0]!, y: primeiro[1]! } : null };
    }).filter((p) => p.pontos.includes(" "));
  }, [pontosDaEmpresa, projecao]);

  function iniciarRastreio() {
    if (encerrado) { toast.error("O manejo desta AUTEX está encerrado."); return; }
    if (!podeRastrear) { toast.error("Seu cargo não pode gravar rastros"); return; }
    if (!empresa) { toast.error("Aguarde carregar a empresa"); return; }
    if (!navigator.geolocation) { toast.error("Este aparelho não oferece GPS pelo navegador"); return; }
    setSessaoId(crypto.randomUUID());
    setPontosAtivos([]);
    setAtual(null);
    setRastreando(true);
    setStatusGps("Procurando sinal de GPS…");
  }

  function pausarRastreio() {
    if (!rastreando) return;
    setRastreando(false);
    setStatusGps("Rastreio pausado. Os pontos já capturados continuam guardados neste aparelho.");
    if (empresa && pontosAtivos.length) void guardarRastroAtivo(empresa, autex, pontosAtivos)
      .catch(() => toast.error("Não foi possível confirmar o salvamento local do rastro pausado."));
  }

  function retomarRastreio() {
    if (encerrado || !podeRastrear) return;
    if (!sessaoId) setSessaoId(crypto.randomUUID());
    setRastreando(true);
    setStatusGps("Retomando o rastro e procurando sinal de GPS…");
  }

  async function capturarFoto(file: File | undefined, posicaoFoto = fotoPendente.current) {
    const coordenada = posicaoFoto?.coordenada ?? atual;
    const rastroFoto = posicaoFoto?.rastroId ?? sessaoId;
    if (!file || !empresa || !rastroFoto || !coordenada) return;
    try {
      const utm = converterParaUTMSirgas2000(coordenada);
      const proximasArvores = arvores.flatMap((a) => a.latitude == null || a.longitude == null ? [] : [{ a, distancia: distanciaMetros(coordenada, { lat: Number(a.latitude), lng: Number(a.longitude) }) }]).sort((a, b) => a.distancia - b.distancia);
      const proximasExplanadas = (explanadas.data ?? []).flatMap((e) => e.latitude == null || e.longitude == null ? [] : [{ e, distancia: distanciaMetros(coordenada, { lat: Number(e.latitude), lng: Number(e.longitude) }) }]).sort((a, b) => a.distancia - b.distancia);
      const arvore = proximasArvores[0]?.distancia != null && proximasArvores[0].distancia <= 100 ? proximasArvores[0].a : null;
      const explanada = !arvore && proximasExplanadas[0]?.distancia != null && proximasExplanadas[0].distancia <= 100 ? proximasExplanadas[0].e : null;
      let foto: FotoGeorreferenciada = {
        id: crypto.randomUUID(), empresaId: empresa, autex, rastroId: rastroFoto,
        blob: file, nome: file.name || `foto-${Date.now()}.jpg`, mimeType: file.type || "image/jpeg",
        lat: coordenada.lat, lng: coordenada.lng, utmZona: utm?.zona ?? null, utmHemisferio: utm?.hemisferio ?? null,
        utmLeste: utm?.leste ?? null, utmNorte: utm?.norte ?? null, precisao: coordenada.precisao ?? null,
        capturadaEm: coordenada.capturado_em ?? new Date().toISOString(), arvoreNumero: arvore?.numero ?? null,
        especie: arvore?.nome_vulgar ?? null, explanadaNome: explanada?.nome ?? null,
      };
      const rotulos = rotularRastros(pontosDaEmpresa);
      const nomeRastro = rotulos.find((r) => r.id === rastroFoto)?.nome ?? `Rastro ${rotulos.length + 1}`;
      try { foto = { ...foto, blobMarcado: await criarFotoMarcada(foto, nomeRastro) }; }
      catch { toast.warning("Foto original salva; não foi possível gravar a sobreposição nesta imagem."); }
      await guardarFotoLocal(foto);
      setFotosRastro((anteriores) => [...anteriores, foto].sort((a, b) => a.capturadaEm.localeCompare(b.capturadaEm)));
      toast.success(foto.blobMarcado ? `Foto salva com coordenadas · ${nomeRastro}.` : "Foto original e coordenadas guardadas neste aparelho.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível guardar a foto."); }
    finally { fotoPendente.current = null; if (inputFoto.current) inputFoto.current.value = ""; }
  }

  function iniciarCapturaFoto() {
    if (!podeRastrear) { toast.error("Seu cargo não pode registrar fotos de campo."); return; }
    if (!empresa) { toast.error("Aguarde carregar a empresa ativa."); return; }
    if (!navigator.geolocation) { toast.error("Este aparelho não oferece GPS pelo navegador."); return; }
    setStatusGps("Capturando uma posição GPS atual para a foto…");
    navigator.geolocation.getCurrentPosition((p) => {
      const coordenada: Coordenada = {
        lat: p.coords.latitude, lng: p.coords.longitude, precisao: p.coords.accuracy,
        capturado_em: new Date(p.timestamp).toISOString(),
      };
      const rastroId = rastreando && sessaoId ? sessaoId : crypto.randomUUID();
      fotoPendente.current = { coordenada, rastroId };
      setAtual(coordenada);
      setStatusGps(`GPS pronto para a foto · precisão de ${Math.round(p.coords.accuracy)} m`);
      inputFoto.current?.click();
    }, (erro) => toast.error(textoErroGps(erro.code)), { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
  }

  async function baixarAreaOffline() {
    const mapa = mapaPdf.data?.[0];
    if (!mapa) { toast.info("Esta AUTEX ainda não tem GeoPDF anexado. Anexe o mapa da AUTEX para baixá-lo neste aparelho."); return; }
    if (!session?.user.id) { toast.error("Entre novamente para salvar o mapa offline neste aparelho."); return; }
    setBaixandoMapaOffline(true);
    try {
      await baixarMapaPdf(mapa, true, session.user.id);
      setMapaExibido("geopdf");
      toast.success("GeoPDF da AUTEX salvo neste aparelho para uso offline.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível baixar o mapa desta área."); }
    finally { setBaixandoMapaOffline(false); }
  }

  const exportarKmz = async () => {
    const pontos = pontosDaEmpresa;
    try { await salvarArquivo({ blob: await gerarKmzComFotos(pontos, fotosRastro, `AUTEX ${autex}`), nome: `rastro_${autex}_fotos.kmz` }); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Falha ao gerar KMZ."); }
  };
  const exportarZipFotos = async () => {
    try { await salvarArquivo({ blob: await gerarZipFotosExif(fotosRastro), nome: `fotos_${autex}.zip` }); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Falha ao gerar ZIP das fotos."); }
  };

  async function encerrarRastreio(): Promise<boolean> {
    if (!podeRastrear || !empresa || busy) return false;
    const estavaRastreando = rastreando;
    setRastreando(false);
    if (!pontosAtivos.length) {
      await guardarRastroAtivo(empresa, autex, []);
      toast.info("Nenhum ponto para salvar; o rastro vazio foi descartado.");
      setSessaoId("");
      return true;
    }
    setBusy(true);
    try {
      const resultado = await salvarRastro({ empresa, autex, pontos: pontosAtivos });
      const atualizados = await persistirRastroLocal(rastros.data ?? [], autex, pontosAtivos);
      qc.setQueryData(rastrosQuery(autex).queryKey, atualizados);
      await guardarRastroAtivo(empresa, autex, []);
      setPontosAtivos([]);
      setStatusGps(resultado.offline ? "Rastro guardado no aparelho; será enviado quando conectar" : "Rastro salvo e compartilhado com a empresa");
      toast.success(resultado.offline ? "Rastro salvo offline" : "Rastro salvo");
      if (!resultado.offline) await qc.invalidateQueries({ queryKey: rastrosQuery(autex).queryKey });
      setSessaoId("");
      return true;
    } catch (error) {
      setRastreando(estavaRastreando);
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar o rastro");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function iniciarNovoRastreio() {
    if (encerrado || !podeRastrear) { toast.error("Seu cargo não pode iniciar um rastro nesta AUTEX."); return; }
    if (pontosAtivos.length) {
      if (!window.confirm("Salvar o rastro atual antes de iniciar um novo?")) return;
      if (!await encerrarRastreio()) return;
    }
    iniciarRastreio();
  }

  function abrirArvore(a: Arvore, posicao?: Coordenada) {
    setGpsCapturadoNoLocal(false);
    setEditando(a);
    setPosicaoEdicao(posicao ?? (a.latitude != null && a.longitude != null ? { lat: Number(a.latitude), lng: Number(a.longitude), precisao: a.gps_precisao == null ? null : Number(a.gps_precisao) } : null));
  }

  const selecionarArvoreMapa = useCallback((arvore: Arvore) => {
    setArvoreSelecionadaMapa(arvore);
  }, []);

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
      <GeoPdfMapa podeVincular={podeAbater} autex={autex} arvores={arvoresVisiveis} grupos={gruposMapa} atual={atual} rastros={pontosDaEmpresa} encerrado={encerrado} onArvore={abrirArvore} />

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
          <span>Mapa local · funciona sem conexão</span>
          <Button type="button" variant="outline" className="min-h-11"
            aria-label="Abrir Modo Campo em tela inteira" onClick={() => { setMapaExibido("gps"); setAcompanharGps(true); setTelaCheia(true); }}>
            <Expand className="size-4" /> Modo Campo
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant="outline" className="min-h-11" disabled={!podeRastrear || !empresa} onClick={iniciarCapturaFoto}>
            <Camera className="size-4" /> Foto com coordenada ({fotosRastro.length})
          </Button>
          <Button type="button" variant="outline" className="min-h-11" disabled={baixandoMapaOffline} onClick={() => void baixarAreaOffline()}>
            <Download className="size-4" /> {baixandoMapaOffline ? "Salvando mapa…" : "Baixar área offline"}
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant={mapaExibido === "gps" ? "default" : "outline"} onClick={() => setMapaExibido("gps")}>Mapa local</Button>
          <Button type="button" size="sm" variant={mapaExibido === "geopdf" ? "default" : "outline"} onClick={() => setMapaExibido("geopdf")}>GeoPDF</Button>
          <Button type="button" size="sm" variant={mapaExibido === "base" ? "default" : "outline"} onClick={() => setMapaExibido("base")}>Mapa base</Button>
        </div>
        {mapaExibido === "base" && empresa ? <MapaBaseLeaflet key={`${empresa}:${autex}`} empresa={empresa} autex={autex} arvores={arvoresVisiveis} rastros={pontosDaEmpresa} atual={atual} alvo={alvoNavegacao} onArvore={abrirArvore} onBaixarOffline={() => void baixarAreaOffline()} baixandoOffline={baixandoMapaOffline} /> : mapaExibido === "geopdf" ? <GeoPdfMapa autex={autex} arvores={arvoresVisiveis} grupos={gruposMapa} atual={atual} rastros={pontosDaEmpresa} encerrado={encerrado} podeVincular={podeAbater} onArvore={abrirArvore} /> : <MapaGpsZoom autex={autex} grupos={gruposMapa} arvores={pontosArvores} percursos={percursos}
          atual={posicaoMapa} alvo={alvoNavegacao?.id ?? null} alvoPosicao={pontoAlvoMapa} aoSelecionar={abrirArvore} />}
      </div>

      {telaCheia && (
        <div role="dialog" aria-modal="true" aria-label="Mapa em tela inteira"
          className="fixed inset-0 z-40 flex flex-col overflow-hidden bg-background"
          style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}>
          <header className="z-20 flex shrink-0 items-center gap-2 border-b bg-card/95 px-2 py-1.5 shadow-sm backdrop-blur">
            <Button type="button" variant="ghost" size="icon" className="size-10 shrink-0"
              aria-label="Sair do Modo Campo" onClick={() => setTelaCheia(false)}>
              <ArrowLeft className="size-5" />
            </Button>
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-sm font-bold">Modo Campo · {autex}</h2>
              <p role="status" className="flex items-center gap-1 truncate text-[11px] text-muted-foreground">
                {online ? <Wifi className="size-3 text-emerald-600" /> : <WifiOff className="size-3 text-amber-600" />}
                {online ? "Conectado" : "Sem internet"} · {atual ? `GPS ${atual.precisao == null ? "ativo" : `±${Math.round(atual.precisao)} m`}` : "Aguardando GPS"}
                · {mapaExibido === "base" ? "camada online" : "mapa local"}
              </p>
            </div>
            <Button size="icon" variant={filtrosAbertos ? "default" : "outline"} className="size-10 shrink-0" aria-label="Pesquisar e filtrar árvores" onClick={() => setFiltrosAbertos((v) => !v)}><Search className="size-4" /></Button>
            <Button size="icon" variant={acompanharGps ? "default" : "outline"} className="size-10 shrink-0" aria-label={acompanharGps ? "Parar acompanhamento da posição GPS" : "Acompanhar minha posição GPS"} title={acompanharGps ? "Acompanhando GPS" : "Acompanhar GPS"} disabled={!atual} onClick={() => setAcompanharGps((v) => !v)}><Crosshair className="size-4" /></Button>
            {podeRastrear && <Button size="icon" variant="outline" className="size-10 shrink-0" aria-label="Tirar foto com coordenada GPS" title="Tirar foto com coordenada GPS" disabled={!empresa} onClick={iniciarCapturaFoto}><Camera className="size-4" /></Button>}
          </header>
          <nav aria-label="Camada do mapa" className="z-20 flex shrink-0 items-center gap-1 overflow-x-auto border-b bg-card/90 px-2 py-1.5">
            <Button size="sm" className="min-h-9" variant={mapaExibido === "gps" ? "default" : "outline"} onClick={() => setMapaExibido("gps")}>Mapa local</Button>
            <Button size="sm" className="min-h-9" variant={mapaExibido === "geopdf" ? "default" : "outline"} onClick={() => setMapaExibido("geopdf")}>GeoPDF</Button>
            <Button size="sm" className="min-h-9" variant={mapaExibido === "base" ? "default" : "outline"} onClick={() => setMapaExibido("base")}>Base online</Button>
            <Button size="sm" className="min-h-9" variant="outline" disabled={baixandoMapaOffline} title="Salva o GeoPDF desta AUTEX no aparelho; bases públicas precisam ficar online." onClick={() => void baixarAreaOffline()}>
              <Download className="size-4" />{baixandoMapaOffline ? "Salvando…" : "Baixar Área Offline"}
            </Button>
          </nav>
          {filtrosAbertos && <div className="z-20 max-h-[27dvh] shrink-0 overflow-y-auto border-b bg-card px-2 py-1.5">{barraFiltros}</div>}
          <main className="relative min-h-0 flex-1 bg-muted">
          {mapaExibido === "base" && empresa ? <div className="absolute inset-0"><MapaBaseLeaflet key={`${empresa}:${autex}:full`} empresa={empresa} autex={autex} arvores={arvoresVisiveis} rastros={pontosDaEmpresa} atual={atual} alvo={alvoNavegacao} onArvore={selecionarArvoreMapa} telaCheia acompanharAtual={acompanharGps} onBaixarOffline={() => void baixarAreaOffline()} baixandoOffline={baixandoMapaOffline} /></div> : mapaExibido === "gps" ? (
            <MapaGpsZoom autex={autex} grupos={gruposMapa} arvores={pontosArvores} percursos={percursos}
                atual={posicaoMapa} alvo={alvoNavegacao?.id ?? null} alvoPosicao={pontoAlvoMapa} aoSelecionar={selecionarArvoreMapa} telaCheia acompanharAtual={acompanharGps} />
          ) : (
            <div className="absolute inset-0 overflow-y-auto p-2">
              <GeoPdfMapa autex={autex} arvores={arvoresVisiveis} grupos={gruposMapa} atual={atual}
                rastros={pontosDaEmpresa} encerrado={encerrado}
                podeVincular={podeAbater} onArvore={selecionarArvoreMapa} telaCheia />
            </div>
          )}
          </main>
          {arvoreSelecionadaMapa && <section aria-label="Árvore selecionada no mapa" className="z-20 mx-2 mb-2 rounded-xl border bg-card/95 p-3 shadow-xl backdrop-blur">
            <div className="flex items-start gap-2">
              <TreePine className="mt-0.5 size-5 shrink-0 text-primary" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">Árvore {arvoreSelecionadaMapa.numero} · {arvoreSelecionadaMapa.nome_vulgar}</p>
                <p className="truncate text-xs text-muted-foreground">Picada {arvoreSelecionadaMapa.picada ?? "—"} · {arvoreSelecionadaMapa.latitude != null && arvoreSelecionadaMapa.longitude != null && atual ? `${Math.round(distanciaMetros(atual, { lat: Number(arvoreSelecionadaMapa.latitude), lng: Number(arvoreSelecionadaMapa.longitude) }))} m` : "coordenada cadastrada"}</p>
              </div>
              <Button size="icon" variant="ghost" className="-mr-2 -mt-2 size-9" aria-label="Fechar árvore selecionada" onClick={() => setArvoreSelecionadaMapa(null)}>×</Button>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Button type="button" size="sm" variant="outline" className="min-h-10" onClick={() => { setAlvoNavegacao(arvoreSelecionadaMapa); setArvoreSelecionadaMapa(null); }}><Navigation className="size-4" /> Navegar</Button>
              <Button type="button" size="sm" className="min-h-10" onClick={() => { abrirArvore(arvoreSelecionadaMapa); setArvoreSelecionadaMapa(null); }}><MapPin className="size-4" /> Ficha da árvore</Button>
            </div>
          </section>}
          <footer className="z-20 flex shrink-0 flex-col gap-2 border-t bg-card/95 px-3 py-2 text-xs text-muted-foreground backdrop-blur">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate">{statusGps}</span>
              {rastreando && <span className="shrink-0 font-semibold text-destructive">● Rastreando · {pontosAtivos.length} pontos</span>}
              {!rastreando && acaoProxima && <Button size="sm" variant="outline" className="min-h-9 shrink-0" onClick={() => abrirArvore(acaoProxima.arvore)}>{acaoProxima.acao === "arrastar" ? <Tractor className="size-4" /> : <TreePine className="size-4" />}{acaoProxima.acao === "arrastar" ? "Arrasto próximo" : "Abate próximo"}</Button>}
            </div>
            {podeRastrear && !encerrado && <div className="grid grid-cols-2 gap-2">
              <Button type="button" className="min-h-11" disabled={busy} onClick={rastreando ? pausarRastreio : pontosAtivos.length ? retomarRastreio : iniciarRastreio}>
                {rastreando ? <Pause className="size-4" /> : <Play className="size-4" />}{rastreando ? "Pausar rastreio" : pontosAtivos.length ? "Retomar rastreio" : "Iniciar rastreio"}
              </Button>
              <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => void iniciarNovoRastreio()}>
                <Play className="size-4" />Novo rastro
              </Button>
              {pontosAtivos.length > 0 && <Button type="button" variant="secondary" className="col-span-2 min-h-11" disabled={busy} onClick={() => void encerrarRastreio()}>
                <Square className="size-4" />Encerrar e salvar rastro ({pontosAtivos.length} pontos)
              </Button>}
            </div>}
          </footer>
        </div>
      )}

      <div role="status" className="rounded-lg bg-secondary px-3 py-2 text-sm">{statusGps}{atual && <div className="mt-1 text-xs">Lat {atual.lat.toFixed(6)} · Lon {atual.lng.toFixed(6)}{utmAtual && ` · UTM SIRGAS 2000 ${utmAtual.zona}${utmAtual.hemisferio} ${Math.round(utmAtual.leste)} E / ${Math.round(utmAtual.norte)} N`} · Precisão {atual.precisao == null ? "—" : `${Math.round(atual.precisao)} m`}</div>}</div>
      {!telaCheia && !encerrado && podeRastrear && <section aria-label="Controles do rastreio GPS" className="grid grid-cols-2 gap-2">
        <Button type="button" className="min-h-11" disabled={busy} onClick={rastreando ? pausarRastreio : pontosAtivos.length ? retomarRastreio : iniciarRastreio}>
          {rastreando ? <Pause /> : <Play />}{busy ? "Salvando…" : rastreando ? "Pausar rastreio" : pontosAtivos.length ? "Retomar rastreio" : "Iniciar rastreio"}
        </Button>
        <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => void iniciarNovoRastreio()}><Play />Novo rastro</Button>
        {pontosAtivos.length > 0 && <Button type="button" variant="secondary" className="col-span-2 min-h-11" disabled={busy} onClick={() => void encerrarRastreio()}><Square />Encerrar e salvar rastro ({pontosAtivos.length} pontos)</Button>}
      </section>}
      <p className="text-xs text-muted-foreground">Durante o rastreio, mantenha o aplicativo aberto e a tela ligada. O GPS continua funcionando sem sinal de celular.</p>
      <div className="flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" disabled={!pontosDaEmpresa.length} onClick={() => void salvarArquivo({ blob: gerarGpx(pontosDaEmpresa, `AUTEX ${autex}`), nome: `rastro_${autex}.gpx` })}><Download />Exportar GPX</Button><Button type="button" size="sm" variant="outline" disabled={!pontosDaEmpresa.length} onClick={() => void salvarArquivo({ blob: gerarKml(pontosDaEmpresa, `AUTEX ${autex}`), nome: `rastro_${autex}.kml` })}><Download />Exportar KML</Button></div>
      <input ref={inputFoto} type="file" accept="image/*" capture="environment" className="sr-only" aria-label="Tirar fotografia georreferenciada" onChange={(e) => void capturarFoto(e.target.files?.[0])} />
      {(fotosRastro.length > 0 || (sessaoId && pontosDaEmpresa.some((p) => p.sessao_id === sessaoId))) && <section className="space-y-2 rounded-lg border bg-card p-3" aria-label="Fotos do rastro">
        <p className="text-sm font-medium">{fotosRastro.length} foto(s) guardada(s) neste aparelho</p>
        <div className="flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" disabled={!pontosDaEmpresa.length && !fotosRastro.length} onClick={() => void exportarKmz()}><Download />Exportar KMZ com fotos</Button><Button type="button" size="sm" variant="outline" disabled={!fotosRastro.length} onClick={() => void exportarZipFotos()}><Download />Baixar Fotos (.ZIP)</Button></div>
        {fotosRastro.length > 0 && <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {fotosRastro.map((foto, indice) => <MiniaturaFotoCampo key={foto.id} foto={foto}
            rastro={rotularRastros(pontosDaEmpresa).find((r) => r.id === foto.rastroId)?.nome ?? `Rastro ${indice + 1}`} />)}
        </div>}
        <p className="text-xs text-muted-foreground">As fotos marcadas mostram o logo, coordenadas GPS, precisão, data e rastro. ZIP mantém os originais e grava metadados GPS no EXIF de JPEG. Tudo é montado offline.</p>
      </section>}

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
