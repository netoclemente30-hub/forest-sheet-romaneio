import type { jsPDF } from "jspdf";
import { COMPRIMENTOS, comoBitola, type PacoteSerrado } from "./madeira-serrada";
import { desenharQr, tamanhoValido, textoEtiqueta, type TamanhoEtiqueta } from "./etiqueta-pdf";
import { urlRastreioSerrado, UUID_RASTREIO } from "./rastreabilidade-serrada";

const br = (n: number, casas: number) => n.toFixed(casas).replace(".", ",");
const medida = (n: number) => String(Number(n)).replace(".", ",");

/**
 * QR of the package label: only the public token of a published sheet. There is no fallback to
 * the package's own id; without a valid token no QR (and no label) is produced.
 */
export function qrPacote(p: Pick<PacoteSerrado, "id" | "publico_id">): string {
  const token = p.publico_id;
  if (!token || !UUID_RASTREIO.test(token) || token.toLowerCase() === p.id.toLowerCase())
    throw new Error(
      "QR do pacote indisponível: gere a etiqueta com internet para publicar a ficha.",
    );
  return urlRastreioSerrado(token);
}

export type ConteudoEtiquetaPacote = {
  numero: string;
  especies: string;
  qualidade: string;
  autex: string;
  data: string;
  bitolas: {
    bitola: string;
    tipo: string;
    especie: string;
    comprimentos: string;
    pecas: number;
    volume: number;
  }[];
  pecas: number;
  volume: number;
};

/** Printable content: thickness × width, pieces per length, quality and totals exactly as stored. */
export function conteudoEtiquetaPacote(p: PacoteSerrado, qualidade = ""): ConteudoEtiquetaPacote {
  const bitolas = p.itens.map((item) => {
    const d = comoBitola(item).distribuicao_pecas;
    return {
      bitola: `${medida(item.grossura)} × ${medida(item.largura)} cm`,
      tipo: item.tipo_peca,
      especie: item.especie,
      comprimentos: COMPRIMENTOS.filter((c) => (d[c] ?? 0) > 0)
        .map((c) => `${c.replace(".", ",")} m × ${d[c]}`)
        .join(" · "),
      pecas: item.total_pecas,
      volume: Number(item.volume_m3),
    };
  });
  return {
    numero: p.numero,
    especies: [...new Set(p.itens.map((i) => i.especie.trim()).filter(Boolean))].join(", "),
    qualidade: qualidade.trim(),
    autex: p.autex.trim(),
    data: p.data.split("-").reverse().join("/"),
    bitolas,
    pecas: bitolas.reduce((n, b) => n + b.pecas, 0),
    volume: Math.round(bitolas.reduce((n, b) => n + b.volume, 0) * 10000) / 10000,
  };
}

export type EtiquetaPacote = { pacote: PacoteSerrado; qualidade?: string };

/** One label per page; the page is exactly the label size in millimetres (print at 100%). */
export async function gerarEtiquetasPacotesPdf(
  etiquetas: EtiquetaPacote[],
  t: TamanhoEtiqueta,
): Promise<jsPDF> {
  if (!etiquetas.length) throw new Error("Selecione ao menos um pacote.");
  if (!tamanhoValido(t)) throw new Error("Tamanho de etiqueta inválido (25 a 300 mm).");
  const qrs = etiquetas.map((e) => qrPacote(e.pacote));
  const { largura: W, altura: H } = t;
  const orientacao = W >= H ? "landscape" : "portrait";
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: [W, H], orientation: orientacao, compress: true });
  const m = Math.max(2, Math.min(W, H) * 0.05);
  etiquetas.forEach(({ pacote, qualidade }, i) => {
    if (i > 0) doc.addPage([W, H], orientacao);
    const c = conteudoEtiquetaPacote(pacote, qualidade);
    const deitada = W >= H * 1.2;
    const qrMm = deitada ? Math.min(H - 2 * m, W * 0.36) : Math.min(W - 2 * m, H * 0.36);
    desenharQr(doc, qrs[i] ?? qrPacote(pacote), m, deitada ? (H - qrMm) / 2 : m, qrMm);
    const x = deitada ? m + qrMm + m : m;
    const y0 = deitada ? m : m + qrMm + m;
    const wTxt = W - x - m;
    const linhas: [string, number, boolean][] = [
      [`PACOTE ${c.numero}`, 1.9, true],
      [c.especies || "Espécie não informada", 1.2, true],
      ...(c.qualidade ? [[`Qualidade: ${c.qualidade}`, 1, true] as [string, number, boolean]] : []),
      ...c.bitolas.flatMap((b): [string, number, boolean][] => [
        [
          `${b.bitola} · ${b.tipo}${c.bitolas.some((o) => o.especie !== b.especie) ? ` · ${b.especie}` : ""} · ${b.pecas} pç`,
          0.95,
          true,
        ],
        [b.comprimentos, 0.8, false],
      ]),
      [`TOTAL ${c.pecas} peças · ${br(c.volume, 4)} m³`, 1.2, true],
      [`AUTEX: ${c.autex || "Não informada"} · ${c.data}`, 0.8, false],
    ];
    const hTot = H - y0 - m;
    const soma = linhas.reduce((n, l) => n + l[1], 0);
    let y = y0;
    for (const [texto, peso, bold] of linhas) {
      const slot = (hTot * peso) / soma;
      textoEtiqueta(
        doc,
        texto,
        x,
        y + slot * 0.05,
        wTxt,
        Math.min(slot / 1.15 / 0.3528, 26 * peso),
        bold,
      );
      y += slot;
    }
  });
  return doc;
}
