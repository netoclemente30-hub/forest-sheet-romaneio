/** Classifica apenas categorias expressamente indicadas como exploráveis. */
export function categoriaExploravel(categoria: string | null | undefined): boolean {
  const normalizada = (categoria ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase().replace(/\s+/g, " ");
  return ["a explorar", "exploravel", "comercial", "corte"].includes(normalizada);
}

export function filtrarArvoresAutex<T extends { autex: string; empresa_id: string | null; categoria: string | null }>(
  arvores: readonly T[], autex: string, empresa: string | null | undefined, mostrarTodas = false,
): T[] {
  if (!empresa) return [];
  return arvores.filter((a) => a.autex === autex && a.empresa_id === empresa && (mostrarTodas || categoriaExploravel(a.categoria)));
}
