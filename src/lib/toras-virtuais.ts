import { volumeTora } from "./volume";

/**
 * A projection is deliberately not a Tora.  Keeping this type outside the
 * inventory model keeps simulations separate from physical stock and balances.
 */
export type ToraVirtual = {
  id: string;
  criadaEm: string;
  empresaId: string;
  autex: string;
  arvore: number;
  secao: string;
  especie: string;
  nomeCientifico: string | null;
  percentualProjetado: number;
  volumeProjetado: number;
  dTopo1: number;
  dTopo2: number;
  dPe1: number;
  dPe2: number;
  comprimento: number;
};

type ArvoreEstimativa = { numero: number; autex: string; nome_vulgar: string; nome_cientifico: string | null; volume: number | string | null; dap: number | string | null; altura: number | string | null };
type ToraFisica = { arvore: number | null; autex: string | null; secao: string | null; volume: number | string | null; d_topo1: number | null; d_topo2: number | null; d_pe1: number | null; d_pe2: number | null; comprimento: number | null };

const arred = (n: number) => Math.round(n * 10_000) / 10_000;
const n = (v: unknown) => Number(v) || 0;

export function proximaSecao(secoes: Array<string | null | undefined>): string {
  const codigos = secoes.map((s) => (s ?? "").trim().toUpperCase()).filter((s) => /^[A-Z]+$/.test(s));
  const ultima = codigos.sort((a, b) => a.localeCompare(b, "en"))[codigos.length - 1];
  if (!ultima) return "A";
  const nums = ultima.split("").map((c) => c.charCodeAt(0) - 64);
  let i = nums.length - 1;
  while (i >= 0 && nums[i] === 26) { nums[i] = 1; i--; }
  if (i < 0) nums.unshift(1); else nums[i] = (nums[i] ?? 0) + 1;
  return nums.map((v) => String.fromCharCode(64 + v)).join("");
}

/** A target is always compared against physical logs first; projections never change it. */
export function volumeDisponivelParaProjecao(inventario: number, percentual: number, fisico: number, virtuaisExistentes = 0) {
  return Math.max(0, arred(inventario * (percentual / 100) - fisico - virtuaisExistentes));
}

export function sugerirToraVirtual(arvore: ArvoreEstimativa, toras: ToraFisica[], existentes: ToraVirtual[], percentualProjetado: number, empresaId: string): ToraVirtual | null {
  const fisicas = toras.filter((t) => t.arvore === arvore.numero && t.autex === arvore.autex);
  const virtuais = existentes.filter((t) => t.arvore === arvore.numero && t.autex === arvore.autex).reduce((s, t) => s + t.volumeProjetado, 0);
  const volume = volumeDisponivelParaProjecao(n(arvore.volume), percentualProjetado, fisicas.reduce((s, t) => s + n(t.volume), 0), virtuais);
  if (!volume) return null;
  const medidas = fisicas.filter((t) => n(t.d_topo1) && n(t.d_topo2) && n(t.d_pe1) && n(t.d_pe2) && n(t.comprimento));
  const media = (campo: keyof ToraFisica, fallback: number) => medidas.length ? medidas.reduce((s, t) => s + n(t[campo]), 0) / medidas.length : fallback;
  const dap = n(arvore.dap) || 40;
  const dTopo = media("d_topo1", dap * 0.82);
  const dPe = media("d_pe1", dap);
  const comprimentoBase = media("comprimento", Math.min(8, n(arvore.altura) || 6));
  // Keep a practical observed length and preserve taper. Diameters are scaled so
  // the stored projection is exactly the Smalian cubage of its five measures.
  const comprimento = comprimentoBase;
  const topo2 = media("d_topo2", dTopo);
  const pe2 = media("d_pe2", dPe);
  const base = volumeTora({ d_topo1: dTopo, d_topo2: topo2, d_pe1: dPe, d_pe2: pe2, comprimento });
  const escala = base > 0 ? Math.sqrt(volume / base) : 1;
  const cubagemEstimada = { d_topo1: arred(dTopo * escala), d_topo2: arred(topo2 * escala), d_pe1: arred(dPe * escala), d_pe2: arred(pe2 * escala), comprimento: arred(comprimento) };
  const secao = proximaSecao([...fisicas.map((t) => t.secao), ...existentes.filter((t) => t.arvore === arvore.numero && t.autex === arvore.autex).map((t) => t.secao)]);
  return { id: crypto.randomUUID(), criadaEm: new Date().toISOString(), empresaId, autex: arvore.autex, arvore: arvore.numero, secao, especie: arvore.nome_vulgar, nomeCientifico: arvore.nome_cientifico, percentualProjetado, volumeProjetado: volumeTora(cubagemEstimada), dTopo1: cubagemEstimada.d_topo1, dTopo2: cubagemEstimada.d_topo2, dPe1: cubagemEstimada.d_pe1, dPe2: cubagemEstimada.d_pe2, comprimento: cubagemEstimada.comprimento };
}

const chave = (empresaId: string, autex: string) => `toras-virtuais:v1:${empresaId}:${autex}`;
export function lerTorasVirtuais(empresaId: string, autex: string): ToraVirtual[] {
  if (typeof localStorage === "undefined") return [];
  try { return JSON.parse(localStorage.getItem(chave(empresaId, autex)) ?? "[]") as ToraVirtual[]; } catch { return []; }
}
export function salvarTorasVirtuais(empresaId: string, autex: string, toras: ToraVirtual[]) {
  localStorage.setItem(chave(empresaId, autex), JSON.stringify(toras));
}

/** CSV apenas de estimativas: o arquivo não declara que as medidas foram aferidas. */
export function exportarVirtuaisSinaflor(toras: ToraVirtual[], empresaId: string, autex: string) {
  if (!empresaId || !autex || !toras.length) throw new Error("Selecione uma empresa, uma AUTEX e seções virtuais.");
  const chaves = new Set<string>();
  const decimal = (v: number) => String(Math.round((v + Number.EPSILON) * 10000) / 10000).replace(".", ",");
  const linhas = [...toras].sort((a, b) => a.arvore - b.arvore || a.secao.localeCompare(b.secao)).map((t) => {
    const secao = t.secao.trim().toUpperCase();
    if (t.empresaId !== empresaId || t.autex !== autex || !Number.isInteger(t.arvore) || t.arvore <= 0 || !/^[A-Z0-9_-]{1,12}$/.test(secao) || ![t.dTopo1,t.dTopo2,t.dPe1,t.dPe2,t.comprimento].every((v) => Number.isFinite(v) && v > 0)) throw new Error("Há seção virtual com identificação ou medidas inválidas.");
    const chave = `${t.arvore}|${secao}`;
    if (chaves.has(chave)) throw new Error(`Seção virtual duplicada: árvore ${t.arvore}, seção ${secao}.`);
    chaves.add(chave);
    return [t.arvore, secao, decimal((t.dTopo1+t.dTopo2)/200), decimal((t.dPe1+t.dPe2)/200), decimal(t.comprimento)].join(";");
  });
  const conteudo = ["Nº Árvore;Secção;Diâmetro 1 (m);Diâmetro 2 (m);Comprimento (m)", ...linhas].join("\r\n") + "\r\n";
  return { blob: new Blob([conteudo], { type: "text/csv;charset=utf-8" }), nome: `estimativas_virtuais_sinaflor_${autex.replace(/[^a-zA-Z0-9_-]+/g, "_")}.csv` };
}

export async function exportarTorasVirtuais(toras: ToraVirtual[], formato: "excel" | "pdf", volumeReal = 0) {
  const cabecalho = ["TIPO", "AUTEX", "Árvore", "Seção virtual", "Espécie", "Aproveitamento projetado", "Volume projetado (m³)", "D topo (cm)", "D pé (cm)", "Comprimento estimado (m)"];
  const linhas = toras.map((t) => ["VIRTUAL — SIMULAÇÃO NÃO OFICIAL", t.autex, t.arvore, t.secao, t.especie, `${t.percentualProjetado}%`, t.volumeProjetado, t.dTopo1, t.dPe1, t.comprimento]);
  const data = new Date().toISOString().slice(0, 10);
  if (formato === "excel") {
    const XLSX = await import("xlsx");
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([["SIMULAÇÃO DE TORAS — NÃO INCORPORA ESTOQUE, SALDO AMBIENTAL, CRÉDITOS OU DOCUMENTOS OFICIAIS"], ["Total real (m³)", arred(volumeReal)], ["Total virtual (m³)", arred(toras.reduce((s, t) => s + t.volumeProjetado, 0))], [], cabecalho, ...linhas]);
    ws["!cols"] = cabecalho.map((h) => ({ wch: Math.max(14, h.length + 2) }));
    XLSX.utils.book_append_sheet(wb, ws, "Toras sugeridas");
    return { blob: new Blob([XLSX.write(wb, { type: "array", bookType: "xlsx" })], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), nome: `toras_sugeridas_${data}.xlsx` };
  }
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ orientation: "landscape", compress: true });
  doc.setFontSize(15); doc.text("TORAS SUGERIDAS — SIMULAÇÃO NÃO OFICIAL", 14, 16);
  doc.setFontSize(9); doc.text("Não incorpora estoque físico, saldo ambiental, créditos florestais ou documentos oficiais.", 14, 22);
  doc.text(`Total real: ${arred(volumeReal)} m³ · Total virtual: ${arred(toras.reduce((s, t) => s + t.volumeProjetado, 0))} m³`, 14, 27);
  autoTable(doc, { startY: 32, head: [cabecalho], body: linhas.map((l) => l.map(String)), styles: { fontSize: 7 }, headStyles: { fillColor: [46, 84, 56] } });
  return { blob: doc.output("blob"), nome: `toras_sugeridas_${data}.pdf` };
}
