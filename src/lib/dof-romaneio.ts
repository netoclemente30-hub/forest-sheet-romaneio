import type { ItemFila } from "@/lib/offline/fila";

export type DofRomaneio = { empresa_id: string; romaneio_id: string; numero: string; alterado_em: string; alterado_por: string };
export type DofHistorico = { operacao_id: string; empresa_id: string; romaneio_id: string; anterior: string | null; novo: string; usuario_id: string; alterado_em: string };
export type DofProjetado = DofRomaneio & { pendente?: boolean; erro?: string };

export function projetarDofs(base: DofRomaneio[], itens: ItemFila[], empresa: string): DofProjetado[] {
  const mapa = new Map(base.filter(d => d.empresa_id === empresa).map(d => [d.romaneio_id, { ...d } as DofProjetado]));
  for (const item of itens) {
    const op = item.op;
    if (op.tipo !== "dof_romaneio" || op.empresa_id !== empresa) continue;
    mapa.set(op.romaneio_id, { empresa_id: empresa, romaneio_id: op.romaneio_id, numero: op.numero,
      alterado_em: op.log.criado_em, alterado_por: item.usuario_id ?? "", pendente: true, ...(item.erro ? { erro: item.erro } : {}) });
  }
  return [...mapa.values()];
}
export function dofDaTora(dofs: DofProjetado[], empresa: string, romaneioId: string | null): DofProjetado | undefined {
  return romaneioId ? dofs.find(d => d.empresa_id === empresa && d.romaneio_id === romaneioId) : undefined;
}
export function pendenciaDof(notasAutorizadas: boolean, dof: DofProjetado | undefined): boolean {
  return notasAutorizadas && !dof;
}
