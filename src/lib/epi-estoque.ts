export type MovimentoEpi = {
  id: string; empresaId: string; epiId: string; quantidade: number;
  tipo: "entrada" | "entrega"; colaboradorId?: string; data: string;
};

/** Calcula uma projeção em memória; não garante concorrência entre aparelhos. */
export function calcularEstoqueEpi(movimentos: readonly MovimentoEpi[], empresaId: string, epiId: string): number {
  if (!empresaId || !epiId) throw new Error("Informe empresa e EPI.");
  const ids = new Set<string>();
  let saldo = 0;
  for (const m of movimentos) {
    if (m.empresaId !== empresaId || m.epiId !== epiId) continue;
    if (!m.id || ids.has(m.id)) throw new Error("Movimentação de EPI duplicada.");
    ids.add(m.id);
    if (!Number.isSafeInteger(m.quantidade) || m.quantidade <= 0) throw new Error("Quantidade inválida.");
    if (m.tipo === "entrega" && !m.colaboradorId) throw new Error("Informe o colaborador.");
    saldo += m.tipo === "entrada" ? m.quantidade : -m.quantidade;
    if (!Number.isSafeInteger(saldo) || saldo < 0) throw new Error("Estoque de EPI insuficiente.");
  }
  return saldo;
}
