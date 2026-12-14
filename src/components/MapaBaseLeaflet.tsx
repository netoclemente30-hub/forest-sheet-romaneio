import { useEffect, useRef, useState } from "react";
import type { Arvore } from "@/lib/data";
import type { Coordenada, PontoRastro } from "@/lib/exploracao";
import { rotularRastros } from "@/lib/rotulos-rastro";
import { Button } from "@/components/ui/button";
import { Crosshair, Download } from "lucide-react";
import { toast } from "sonner";
import "leaflet/dist/leaflet.css";

export type MapaBase = "satelite" | "topografico" | "limpo";
const CAMADAS: Record<MapaBase, { nome: string; url: string; maxZoom: number; atribuicao: string; subdomains?: string }> = {
  satelite: { nome: "Satélite", url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", maxZoom: 19, atribuicao: 'Tiles © <a href="https://www.esri.com/" target="_blank" rel="noreferrer">Esri</a> · Sources: Esri, Maxar, Earthstar Geographics, and the GIS User Community' },
  topografico: { nome: "Relevo / Topográfico", url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", maxZoom: 17, atribuicao: 'Map data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>, SRTM · Map style © <a href="https://opentopomap.org">OpenTopoMap</a>', subdomains: "abc" },
  limpo: { nome: "Mapa Base Limpo", url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", maxZoom: 19, atribuicao: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>', subdomains: "abc" },
};

export function MapaBaseLeaflet({ arvores, rastros, atual, alvo, empresa, autex, onArvore, telaCheia = false, acompanharAtual = false, onBaixarOffline, baixandoOffline = false }: {
  arvores: Arvore[]; rastros: PontoRastro[]; atual: Coordenada | null; alvo: Arvore | null;
  empresa: string; autex: string; onArvore: (arvore: Arvore) => void; telaCheia?: boolean; acompanharAtual?: boolean;
  onBaixarOffline?: () => void; baixandoOffline?: boolean;
}) {
  const elemento = useRef<HTMLDivElement>(null);
  const mapa = useRef<import("leaflet").Map | null>(null);
  const camadas = useRef<import("leaflet").LayerGroup | null>(null);
  const camadaBase = useRef<import("leaflet").TileLayer | null>(null);
  const leaflet = useRef<typeof import("leaflet") | null>(null);
  const [base, setBase] = useState<MapaBase>(() => {
    try { return localStorage.getItem(`mapa-base:${empresa}:${autex}`) as MapaBase || "limpo"; }
    catch { return "limpo"; }
  });
  const [pronto, setPronto] = useState(false);

  useEffect(() => {
    let ativo = true;
    let instancia: import("leaflet").Map | null = null;
    void import("leaflet").then((L) => {
      if (!ativo || !elemento.current) return;
      leaflet.current = L;
      const coords = arvores.filter((a) => a.latitude != null && a.longitude != null);
      const centro: [number, number] = atual ? [atual.lat, atual.lng]
        : coords[0] ? [Number(coords[0].latitude), Number(coords[0].longitude)] : [-8.5, -63.5];
      instancia = L.map(elemento.current, { zoomControl: false, attributionControl: true }).setView(centro, 14);
      mapa.current = instancia;
      camadas.current = L.layerGroup().addTo(instancia);
      L.control.zoom({ position: "bottomright" }).addTo(instancia);
      setPronto(true);
      setTimeout(() => instancia?.invalidateSize(), 0);
    }).catch(() => toast.error("Não foi possível inicializar o mapa base."));
    return () => { ativo = false; setPronto(false); instancia?.remove(); mapa.current = null; camadas.current = null; camadaBase.current = null; };
  }, [empresa, autex]);

  useEffect(() => {
    const L = leaflet.current, m = mapa.current;
    if (!pronto || !L || !m) return;
    camadaBase.current?.remove();
    const c = CAMADAS[base];
    camadaBase.current = L.tileLayer(c.url, { attribution: c.atribuicao, maxZoom: 19, maxNativeZoom: c.maxZoom, ...(c.subdomains ? { subdomains: c.subdomains } : {}) }).addTo(m);
    try { localStorage.setItem(`mapa-base:${empresa}:${autex}`, base); } catch { /* selection remains in memory */ }
  }, [base, empresa, autex, pronto]);

  useEffect(() => {
    if (acompanharAtual && atual) mapa.current?.setView([atual.lat, atual.lng], Math.max(15, mapa.current.getZoom()));
  }, [acompanharAtual, atual?.lat, atual?.lng]);

  useEffect(() => {
    const L = leaflet.current, m = mapa.current, g = camadas.current;
    if (!pronto || !L || !m || !g) return;
    g.clearLayers();
    for (const a of arvores) {
      if (a.latitude == null || a.longitude == null) continue;
      const marker = L.circleMarker([Number(a.latitude), Number(a.longitude)], { radius: 5, color: "#fff", weight: 2, fillColor: a.abatida_em ? "#2563eb" : "#16a34a", fillOpacity: 1 }).bindTooltip(`Árvore ${a.numero} · ${a.nome_vulgar}`);
      marker.on("click", () => onArvore(a));
      marker.addTo(g);
    }
    for (const rastro of rotularRastros(rastros)) {
      if (rastro.pontos.length > 1) L.polyline(rastro.pontos.map((p) => [p.lat, p.lng] as [number, number]), { color: "#ea580c", weight: 3 }).addTo(g);
      const inicio = rastro.pontos[0];
      if (inicio) L.marker([inicio.lat, inicio.lng], { interactive: false, icon: L.divIcon({
        className: "rastro-label-icon",
        html: `<span style="display:block;padding:3px 7px;border:1px solid #c2410c;border-radius:6px;background:#fff;color:#7c2d12;font:700 12px system-ui;white-space:nowrap;box-shadow:0 1px 4px #0005">${rastro.nome}</span>`,
        iconSize: [80, 24], iconAnchor: [0, 24],
      }) }).addTo(g);
    }
    if (atual) L.circleMarker([atual.lat, atual.lng], { radius: 7, color: "#fff", weight: 2, fillColor: "#7c3aed", fillOpacity: 1 }).bindTooltip(`GPS · precisão ${atual.precisao == null ? "—" : `${Math.round(atual.precisao)} m`}`).addTo(g);
    if (atual && alvo?.latitude != null && alvo.longitude != null) {
      L.polyline([[atual.lat, atual.lng], [Number(alvo.latitude), Number(alvo.longitude)]], { color: "#be123c", weight: 3, dashArray: "8 8" }).addTo(g);
      L.circleMarker([Number(alvo.latitude), Number(alvo.longitude)], { radius: 8, color: "#fff", weight: 2, fillColor: "#be123c", fillOpacity: 1 }).bindTooltip(`Alvo: árvore ${alvo.numero}`).addTo(g);
    }
  }, [arvores, rastros, atual, alvo, pronto, onArvore]);

  return <section aria-label="Mapa base online" className={(telaCheia ? "relative min-h-0 h-full flex-1" : "relative") + " overflow-hidden rounded-xl border bg-muted"}>
    <div ref={elemento} className={(telaCheia ? "absolute inset-0" : "h-[360px] sm:h-[440px]") + " z-0 bg-muted"} />
    <div className="absolute left-2 top-2 z-[500] flex max-w-[calc(100%-1rem)] flex-wrap items-center gap-1 rounded-xl border bg-background/95 p-1.5 shadow-lg backdrop-blur">
      <label className="sr-only" htmlFor="seletor-mapa-base">Camada base</label>
      <select id="seletor-mapa-base" aria-label="Camada base" value={base} onChange={(e) => setBase(e.target.value as MapaBase)} className="h-10 max-w-52 rounded-md border bg-background px-2 text-sm">
        {(Object.keys(CAMADAS) as MapaBase[]).map((key) => <option key={key} value={key}>{CAMADAS[key].nome}</option>)}
      </select>
      <Button type="button" size="icon" variant="outline" aria-label="Centralizar posição GPS" disabled={!atual} onClick={() => atual && mapa.current?.setView([atual.lat, atual.lng], Math.max(15, mapa.current.getZoom()))}><Crosshair className="size-4" /></Button>
      <Button type="button" size="sm" variant="outline" disabled={!onBaixarOffline || baixandoOffline} title="Salva o GeoPDF desta AUTEX no aparelho. As camadas públicas continuam online." onClick={onBaixarOffline}><Download className="size-4" />{baixandoOffline ? "Salvando…" : "Área offline"}</Button>
    </div>
    <div className="absolute bottom-2 left-2 z-[400] max-w-[calc(100%-1rem)] rounded-md bg-background/90 px-2 py-1 text-[11px] leading-tight text-muted-foreground shadow backdrop-blur">
      Camada base online · {CAMADAS[base].nome}. Sem rede, use Mapa local ou GeoPDF armazenado.
    </div>
  </section>;
}
