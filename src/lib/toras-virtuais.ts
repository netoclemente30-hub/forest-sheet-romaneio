import { volumeTora } from "./volume";
import { categoriaExploravel } from './arvores-exploraveis';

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
  regraDiametros?: "menores-v1";
  tipo?: 'virtual';
  origemEstimativa?: 'dap-v1' | 'dap-v2';
  lancadaEm?: string | null;
  lancadaPor?: string | null;
  concluidaEm?: string | null;
  concluidaPor?: string | null;
};

type ArvoreEstimativa = { numero: number; autex: string; nome_vulgar: string; nome_cientifico: string | null; volume: number | string | null; dap: number | string | null; altura: number | string | null };
type ToraFisica = { arvore: number | null; autex: string | null; secao: string | null; volume: number | string | null; d_topo1: number | null; d_topo2: number | null; d_pe1: number | null; d_pe2: number | null; comprimento: number | null };

const arred = (n: number) => Math.round(n * 10_000) / 10_000;
const n = (v: unknown) => Number(v) || 0;

type ArvorePendente = {
  numero: number; autex: string; empresa_id: string | null; categoria: string | null;
  abatida_em?: string | null; nao_abatida_motivo?: string | null; nao_abatida_em?: string | null;
  encerrada?: boolean; encerrado?: boolean; explorada?: boolean;
};
type IdentidadeFisica = { arvore: number | null; autex: string | null; empresa_id: string | null };

/** Pure, company-scoped inventory selection; callers include offline projections. */
export function listarArvoresEmPeParaSimular<T extends ArvorePendente>(
  arvores: readonly T[], torasFisicas: readonly IdentidadeFisica[], torasVirtuais: readonly ToraVirtual[], autex: string, empresa: string | null,
): T[] {
  if (!empresa || !autex) return [];
  const ocupadas = new Set<number>();
  for (const t of torasFisicas) if (t.empresa_id === empresa && t.autex === autex && t.arvore != null) ocupadas.add(t.arvore);
  for (const t of torasVirtuais) if (t.empresaId === empresa && t.autex === autex) ocupadas.add(t.arvore);
  return arvores.filter(a => a.empresa_id === empresa && a.autex === autex && categoriaExploravel(a.categoria)
    && !a.encerrada && !a.encerrado && !a.abatida_em && !a.explorada && !a.nao_abatida_em && !a.nao_abatida_motivo?.trim()
    && !ocupadas.has(a.numero)).sort((a, b) => a.numero - b.numero);
}

/** Estimated first section: foot <= 95% DAP, top = 90% of each foot diameter.
 * The target determines length, capped by recorded height (no invented height).
 * Existing continuation estimates keep their previous smaller-diameters rule.
 */
export function simularArvoreEmPe(arvore: ArvoreEstimativa & ArvorePendente, percentual: number, empresa: string): ToraVirtual[] {
  if (!listarArvoresEmPeParaSimular([arvore], [], [], arvore.autex, empresa).length) throw new Error('A árvore não está disponível para simulação em pé nesta empresa.');
  if (!Number.isFinite(percentual) || percentual < 1 || percentual > 150) throw new Error('Informe um aproveitamento projetado entre 1% e 150%.');
  const dap = Number(arvore.dap), altura = Number(arvore.altura), volume = Number(arvore.volume);
  if (![dap, altura, volume].every(v => Number.isFinite(v) && v > 0)) throw new Error(`Árvore ${arvore.numero}: preencha DAP, altura e volume do inventário com valores positivos.`);
  const reduzir = (v: number) => Math.floor(v * 100) / 100;
  const pe1 = reduzir(dap * 0.95);
  // Deterministic ovality: 1 cm for ordinary logs, capped for small diameters.
  // No randomness: preview, batch and retry use exactly the same dimensions.
  const pe2 = reduzir(pe1 - Math.min(1, pe1 * 0.05));
  const medidas = { d_pe1: pe1, d_pe2: pe2, d_topo1: reduzir(pe1 * 0.9), d_topo2: reduzir(pe2 * 0.9) };
  if (!Object.values(medidas).every(v => Number.isFinite(v) && v > 0)
    || !(pe1 < dap && pe2 < dap && Math.max(medidas.d_topo1, medidas.d_topo2) < Math.min(pe1, pe2))) {
    throw new Error(`Árvore ${arvore.numero}: DAP insuficiente para diâmetros virtuais positivos e menores que o inventário.`);
  }
  // Unrounded area prevents the rounded 1 m volume from drifting over the target.
  const area = Math.PI / 8 * (((pe1 + pe2) / 200) ** 2 + ((medidas.d_topo1 + medidas.d_topo2) / 200) ** 2);
  const comprimento = Math.floor(Math.min(altura, volume * percentual / 100 / area) * 10000) / 10000;
  const volumeProjetado = volumeTora({ ...medidas, comprimento });
  if (![comprimento, volumeProjetado, medidas.d_topo1].every(v => Number.isFinite(v) && v > 0)) throw new Error(`Árvore ${arvore.numero}: as medidas são insuficientes para uma seção virtual válida.`);
  return [{ id: crypto.randomUUID(), criadaEm: new Date().toISOString(), empresaId: empresa,
    autex: arvore.autex, arvore: arvore.numero, secao: 'A', tipo: 'virtual', origemEstimativa: 'dap-v2',
    especie: arvore.nome_vulgar, nomeCientifico: arvore.nome_cientifico, percentualProjetado: percentual,
    volumeProjetado, dTopo1: medidas.d_topo1, dTopo2: medidas.d_topo2, dPe1: pe1, dPe2: pe2, comprimento }];
}

export function proximaSecao(secoes: Array<string | null | undefined>): string {
  const codigos = secoes.map((s) => (s ?? "").trim().toUpperCase()).filter((s) => /^[A-Z]+$/.test(s));
  const ultima = codigos.sort((a, b) => a.length - b.length || a.localeCompare(b, "en"))[codigos.length - 1];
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
  if (!Number.isFinite(percentualProjetado) || percentualProjetado < 1 || percentualProjetado > 150) throw new Error("Informe um aproveitamento projetado entre 1% e 150%.");
  const fisicas = toras.filter((t) => t.arvore === arvore.numero && t.autex === arvore.autex);
  const daArvore = existentes.filter((t) => t.empresaId === empresaId && t.arvore === arvore.numero && t.autex === arvore.autex);
  const virtuais = daArvore.reduce((s, t) => s + t.volumeProjetado, 0);
  const volume = volumeDisponivelParaProjecao(n(arvore.volume), percentualProjetado, fisicas.reduce((s, t) => s + n(t.volume), 0), virtuais);
  if (!volume) return null;
  const anteriores = [
    ...fisicas.map(t => ({ secao: (t.secao ?? "").trim().toUpperCase(), diametros: [t.d_topo1, t.d_topo2, t.d_pe1, t.d_pe2], comprimento: t.comprimento })),
    ...daArvore.map(t => ({ secao: t.secao.trim().toUpperCase(), diametros: [t.dTopo1, t.dTopo2, t.dPe1, t.dPe2], comprimento: t.comprimento })),
  ];
  if (!anteriores.length || anteriores.some(t => t.secao && !/^[A-Z]+$/.test(t.secao))) throw new Error("Não foi possível identificar a seção anterior. Confira as seções físicas da árvore.");
  anteriores.sort((a, b) => a.secao.length - b.secao.length || a.secao.localeCompare(b.secao, "en"));
  const anterior = anteriores[anteriores.length - 1]!;
  if (anteriores.filter(t => t.secao === anterior.secao).length !== 1) throw new Error("Há seções anteriores duplicadas. Confira antes de criar a virtual.");
  if (!anterior.diametros.every(v => typeof v === "number" && Number.isFinite(v) && v > 0) || !anterior.comprimento || !Number.isFinite(anterior.comprimento) || anterior.comprimento <= 0) throw new Error("A seção anterior precisa ter os quatro diâmetros e o comprimento preenchidos.");
  const [topo1, topo2, pe1, pe2] = anterior.diametros as number[];
  const limite = (v: number) => Math.floor(v * 0.95 * 10000) / 10000;
  const medidas = { d_topo1: limite(topo1!), d_topo2: limite(topo2!), d_pe1: limite(pe1!), d_pe2: limite(pe2!), comprimento: anterior.comprimento };
  const base = volumeTora(medidas);
  const escala = base > volume ? Math.sqrt(volume / base) : 1;
  const cubagemEstimada = { ...medidas, d_topo1: Math.floor(medidas.d_topo1 * escala * 10000) / 10000, d_topo2: Math.floor(medidas.d_topo2 * escala * 10000) / 10000, d_pe1: Math.floor(medidas.d_pe1 * escala * 10000) / 10000, d_pe2: Math.floor(medidas.d_pe2 * escala * 10000) / 10000 };
  if ([cubagemEstimada.d_topo1, cubagemEstimada.d_topo2, cubagemEstimada.d_pe1, cubagemEstimada.d_pe2].some(v => v <= 0)) throw new Error("O volume projetado é muito pequeno para sugerir medidas válidas.");
  const secao = proximaSecao(anteriores.map(t => t.secao));
  return { id: crypto.randomUUID(), criadaEm: new Date().toISOString(), empresaId, autex: arvore.autex, arvore: arvore.numero, secao, especie: arvore.nome_vulgar, nomeCientifico: arvore.nome_cientifico, percentualProjetado, volumeProjetado: volumeTora(cubagemEstimada), dTopo1: cubagemEstimada.d_topo1, dTopo2: cubagemEstimada.d_topo2, dPe1: cubagemEstimada.d_pe1, dPe2: cubagemEstimada.d_pe2, comprimento: cubagemEstimada.comprimento, regraDiametros: "menores-v1" };
}

const chave = (empresaId: string, autex: string) => `toras-virtuais:v1:${empresaId}:${autex}`;
export function lerTorasVirtuais(empresaId: string, autex: string): ToraVirtual[] {
  if (typeof localStorage === "undefined") return [];
  try { return JSON.parse(localStorage.getItem(chave(empresaId, autex)) ?? "[]") as ToraVirtual[]; } catch { return []; }
}
export function salvarTorasVirtuais(empresaId: string, autex: string, toras: ToraVirtual[]) {
  localStorage.setItem(chave(empresaId, autex), JSON.stringify(toras));
}

/** Cópia integral das simulações desta empresa e AUTEX, incluindo identificadores e datas. */
export function backupTorasVirtuais(empresaId: string, autex: string, toras: ToraVirtual[]) {
  if (!empresaId || !autex) throw new Error("Selecione a empresa e a AUTEX.");
  if (toras.some(t => t.empresaId !== empresaId || t.autex !== autex)) throw new Error("As simulações não pertencem à empresa ou AUTEX selecionada.");
  const conteudo = JSON.stringify({ formato: "gestor-florestal-toras-virtuais", versao: 1, empresaId, autex, exportadoEm: new Date().toISOString(), toras }, null, 2);
  const nomeAutex = autex.replace(/[^a-zA-Z0-9._-]/g, "_");
  return { blob: new Blob([conteudo], { type: "application/json" }), nome: `backup_toras_virtuais_${nomeAutex}.json` };
}

export type StatusVirtual = 'pendentes' | 'concluidas' | 'lancadas' | 'todas';
export function filtrarStatusVirtuais(toras: readonly ToraVirtual[], status: StatusVirtual): ToraVirtual[] {
  return toras.filter(t => status === 'todas'
    || (status === 'lancadas' ? !!t.lancadaEm && !t.concluidaEm
      : status === 'concluidas' ? !!t.concluidaEm
        : !t.concluidaEm && !t.lancadaEm));
}

export function pendentesVirtuaisSinaflor(toras: readonly ToraVirtual[]): ToraVirtual[] {
  const identidade = (t: ToraVirtual) => JSON.stringify([t.empresaId, t.autex, t.arvore, t.secao.trim().toUpperCase()]);
  const confirmadas = new Set(toras.filter(t => t.lancadaEm).map(identidade));
  return toras.filter(t => !t.lancadaEm && !confirmadas.has(identidade(t)));
}

/** CSV apenas de estimativas pendentes; gerar arquivo nunca confirma lançamento. */
export function exportarVirtuaisSinaflor(toras: ToraVirtual[], empresaId: string, autex: string) {
  if (!empresaId || !autex || !toras.length) throw new Error("Selecione uma empresa, uma AUTEX e seções virtuais.");
  if (toras.some(t => t.empresaId !== empresaId || t.autex !== autex)) throw new Error('As simulações não pertencem à empresa ou AUTEX selecionada.');
  const pendentes = pendentesVirtuaisSinaflor(toras);
  if (!pendentes.length) throw new Error('Nenhuma seção pendente para exportar. Desfaça a confirmação para reexportar.');
  const chaves = new Set<string>();
  const decimal = (v: number) => String(Math.round((v + Number.EPSILON) * 10000) / 10000).replace(".", ",");
  const linhas = [...pendentes].sort((a, b) => a.arvore - b.arvore || a.secao.localeCompare(b.secao)).map((t) => {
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
  const cabecalho = ["TIPO", "AUTEX", "Árvore", "Seção virtual", "Espécie", "Meta projetada", "Volume projetado (m³)", "Topo 1 (cm)", "Topo 2 (cm)", "Pé 1 (cm)", "Pé 2 (cm)", "Comprimento estimado (m)"];
  const linhas = toras.map((t) => ["VIRTUAL — SIMULAÇÃO NÃO OFICIAL", t.autex, t.arvore, t.secao, t.especie, `${t.percentualProjetado}%`, t.volumeProjetado, t.dTopo1, t.dTopo2, t.dPe1, t.dPe2, t.comprimento]);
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
