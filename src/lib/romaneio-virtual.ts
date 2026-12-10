import type { ToraVirtual } from './toras-virtuais';
import type { ArquivoGerado } from './arquivo';

export const AVISO_ROMANEIO_VIRTUAL = 'ROMANEIO SIMULADO — PROJEÇÃO NÃO OFICIAL (NÃO INCORPORA ESTOQUE FÍSICO)';
export type CabecalhoVirtual = { placa: string; julieta: string; motorista: string; cpf: string; destino: string; data: string; descricao_rota?: string };
export type ArvoreRomaneioVirtual = { empresa_id: string | null; autex: string; numero: number; picada: string | number | null; nome_cientifico?: string | null };
export type ItemRomaneioVirtual = ToraVirtual & { tipo: 'virtual'; picada: string | number | null };
export const formatarVolumeVirtual = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
const unidades = (v: number) => Math.round(v * 10000);

/** Pure snapshot: no database, queue, stock mutation or generated official number. */
export function montarRomaneioVirtual(toras: readonly ToraVirtual[], arvores: readonly ArvoreRomaneioVirtual[], empresa: string, autex: string, cab: CabecalhoVirtual) {
  if (!empresa || !autex || !toras.length) throw new Error('Selecione uma empresa, AUTEX e pelo menos uma seção virtual.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cab.data) || !Number.isFinite(Date.parse(cab.data)) || new Date(cab.data).toISOString().slice(0, 10) !== cab.data) throw new Error('Informe uma data válida.');
  const vistas = new Set<string>();
  const inventario = new Map(arvores.filter(a => a.empresa_id === empresa && a.autex === autex).map(a => [a.numero, a]));
  const itens: ItemRomaneioVirtual[] = toras.map(t => {
    if (t.empresaId !== empresa || t.autex !== autex || (t.tipo && t.tipo !== 'virtual')) throw new Error('Selecione somente simulações desta empresa e AUTEX.');
    if (!Number.isInteger(t.arvore) || t.arvore <= 0 || !t.secao.trim() || !t.especie.trim() || ![t.dTopo1, t.dTopo2, t.dPe1, t.dPe2, t.comprimento, t.volumeProjetado].every(v => Number.isFinite(v) && v > 0)) throw new Error('Seção virtual com identificação ou medidas inválidas.');
    const chave = JSON.stringify([t.arvore, t.secao.trim().toUpperCase()]);
    if (vistas.has(chave)) throw new Error('Há seções virtuais duplicadas na seleção.');
    vistas.add(chave);
    const a = inventario.get(t.arvore);
    return { ...t, tipo: 'virtual' as const, picada: a?.picada ?? null, nomeCientifico: t.nomeCientifico || a?.nome_cientifico || null, volumeProjetado: unidades(t.volumeProjetado) / 10000 };
  }).sort((a, b) => a.arvore - b.arvore || a.secao.localeCompare(b.secao));
  const grupos = new Map<string, { especie: string; quantidade: number; unidades: number }>();
  for (const t of itens) {
    const especie = t.especie.trim();
    const g = grupos.get(especie) ?? { especie, quantidade: 0, unidades: 0 };
    g.quantidade++; g.unidades += unidades(t.volumeProjetado); grupos.set(especie, g);
  }
  const resumo = [...grupos.values()].sort((a, b) => a.especie.localeCompare(b.especie, 'pt-BR')).map(g => ({ especie: g.especie, quantidade: g.quantidade, volume: g.unidades / 10000 }));
  return { tipo: 'romaneio_virtual' as const, aviso: AVISO_ROMANEIO_VIRTUAL, empresa, autex, cab: { ...cab }, itens, resumo, quantidade: itens.length, volume: itens.reduce((s, t) => s + unidades(t.volumeProjetado), 0) / 10000 };
}
export type RomaneioVirtual = ReturnType<typeof montarRomaneioVirtual>;

export async function exportarRomaneioVirtual(r: RomaneioVirtual, formato: 'pdf' | 'excel'): Promise<ArquivoGerado> {
  const titulo = ['Árvore', 'Picada', 'Seção', 'Espécie', 'Nome científico', 'Topo 1 (cm)', 'Topo 2 (cm)', 'Pé 1 (cm)', 'Pé 2 (cm)', 'Comp. (m)', 'Volume (m³)'];
  const linhas = r.itens.map(t => [t.arvore, t.picada ?? '—', t.secao, t.especie, t.nomeCientifico ?? '—', t.dTopo1, t.dTopo2, t.dPe1, t.dPe2, t.comprimento, t.volumeProjetado]);
  const nome = `romaneio_simulado_${r.autex.replace(/[^\w-]/g, '_')}_${r.cab.data}`;
  const data = r.cab.data.split('-').reverse().join('/');
  const detalhes = [`AUTEX: ${r.autex} | Data: ${data}`, `Cavalo: ${r.cab.placa || '—'} | Julieta: ${r.cab.julieta || '—'}`, `Motorista: ${r.cab.motorista || '—'} | CPF: ${r.cab.cpf || '—'}`, `Destino/Cliente: ${r.cab.destino || '—'}`];
  if (formato === 'excel') {
    const XLSX = await import('xlsx');
    const linhasExcel = [[AVISO_ROMANEIO_VIRTUAL], ...detalhes.map(d => [d]), [`Descrição da Rota: ${r.cab.descricao_rota || '—'}`], [], titulo, ...linhas, [], ['Resumo por espécie', 'Quantidade', 'Volume (m³)'], ...r.resumo.map(g => [g.especie, g.quantidade, g.volume]), ['TOTAL VIRTUAL', r.quantidade, r.volume], [AVISO_ROMANEIO_VIRTUAL]];
    const ws = XLSX.utils.aoa_to_sheet(linhasExcel);
    ws['!cols'] = [12, 12, 10, 24, 32, 14, 14, 14, 14, 14, 18].map(wch => ({ wch }));
    ws['!merges'] = [0, 1, 2, 3, 4, 5, linhasExcel.length - 1].map(row => ({ s: { r: row, c: 0 }, e: { r: row, c: 10 } }));
    for (let i = 0; i < linhas.length; i++) ws[XLSX.utils.encode_cell({ r: 8 + i, c: 10 })].z = '0.0000';
    for (let i = 0; i <= r.resumo.length; i++) ws[XLSX.utils.encode_cell({ r: 10 + linhas.length + i, c: 2 })].z = '0.0000';
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Romaneio simulado');
    return { nome: nome + '.xlsx', blob: new Blob([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }) };
  }
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF({ orientation: 'landscape', compress: true });
  doc.setFontSize(10);
  let y = 25;
  for (const detalhe of detalhes) {
    const partes = doc.splitTextToSize(detalhe, 270) as string[];
    doc.text(partes, 12, y); y += partes.length * 5 + 2;
  }
  autoTable(doc, { startY: y, margin: { top: 24, bottom: 18, left: 12, right: 12 }, head: [['Descrição da Rota']], body: [[r.cab.descricao_rota || '—']], styles: { fontSize: 9, overflow: 'linebreak' }, headStyles: { fillColor: [80, 65, 110] } });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
  autoTable(doc, { startY: y, margin: { top: 24, bottom: 18, left: 12, right: 12 }, head: [titulo], body: linhas.map(l => l.map((v, i) => i === 10 ? formatarVolumeVirtual(Number(v)) : String(v))), styles: { fontSize: 8, cellPadding: 2 }, headStyles: { fillColor: [80, 65, 110] }, columnStyles: { 3: { cellWidth: 35 }, 4: { cellWidth: 42 } } });
  const fim = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  autoTable(doc, { startY: fim + 7, margin: { top: 24, bottom: 18, left: 12, right: 12 }, head: [['Resumo por espécie', 'Quantidade', 'Volume (m³)']], body: [...r.resumo.map(g => [g.especie, g.quantidade, formatarVolumeVirtual(g.volume)]), ['TOTAL VIRTUAL', r.quantidade, formatarVolumeVirtual(r.volume)]], styles: { fontSize: 9 }, headStyles: { fillColor: [80, 65, 110] } });
  for (let p = 1; p <= doc.getNumberOfPages(); p++) {
    doc.setPage(p); doc.setTextColor(95, 60, 100); doc.setFontSize(10);
    doc.text(AVISO_ROMANEIO_VIRTUAL, 148.5, 12, { align: 'center', maxWidth: 275 });
    doc.setFontSize(8); doc.text(`SIMULAÇÃO VIRTUAL · Sem baixa de estoque ou romaneio oficial · Página ${p}/${doc.getNumberOfPages()}`, 148.5, 202, { align: 'center' });
  }
  return { nome: nome + '.pdf', blob: doc.output('blob') };
}
