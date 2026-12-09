import type { Arvore, Tora } from "@/lib/data";
import type { ToraVirtual } from "@/lib/toras-virtuais";
import { fmtM3 } from "@/lib/volume";
import { adicionarLogoPdf } from "@/lib/logo-gestor";

export function dadosRelatorioBase(arvores: Arvore[], fisicas: Tora[], virtuais: ToraVirtual[]) {
  return arvores.map(a => {
    const reais = fisicas.filter(t => t.empresa_id === a.empresa_id && t.autex === a.autex && t.arvore === a.numero);
    const simuladas = virtuais.filter(t => t.empresaId === a.empresa_id && t.autex === a.autex && t.arvore === a.numero);
    const secReal = reais.map(t => `${t.secao || "sem seção"}: ${fmtM3(Number(t.volume ?? 0))} m³`).join("\n") || "—";
    const secVirtual = simuladas.map(t => `${t.secao}: ${fmtM3(Number(t.volumeProjetado ?? 0))} m³`).join("\n") || "—";
    return [a.autex || "—", String(a.numero), a.nome_vulgar, fmtM3(Number(a.volume ?? 0)), secReal, secVirtual];
  });
}
export async function exportarPdfBase(arvores: Arvore[], fisicas: Tora[], virtuais: ToraVirtual[], filtro: string) {
  const { jsPDF } = await import("jspdf");
  const autoTable = (await import("jspdf-autotable")).default;
  const doc = new jsPDF({ orientation: "landscape", compress: true });
  await adicionarLogoPdf(doc, 14, 7, 15);
  doc.setFontSize(15);
  doc.text("RELATÓRIO DA BASE — ÁRVORES", 33, 14);
  doc.setFontSize(9);
  doc.text(`Filtro: ${filtro} · ${arvores.length} árvore(s) · ${new Date().toLocaleString("pt-BR")}`, 33, 20);
  doc.text("As seções virtuais são estimativas e não integram o estoque físico.", 14, 26);
  autoTable(doc, {
    startY: 30,
    head: [["AUTEX", "Árvore", "Espécie", "Vol. base m³", "Seções reais", "Seções VIRTUAIS (simulação)"]],
    body: dadosRelatorioBase(arvores, fisicas, virtuais),
    styles: { fontSize: 8, overflow: "linebreak", cellPadding: 2 },
    headStyles: { fillColor: [46, 84, 56] },
    columnStyles: { 5: { fillColor: [255, 247, 205], textColor: [80, 50, 0] } },
  });
  return { blob: doc.output("blob"), nome: "relatorio_arvores_base.pdf" };
}
