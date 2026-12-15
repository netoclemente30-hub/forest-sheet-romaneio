/** Apenas erros comprovados de objeto ausente indicam estrutura pendente. */
export function estruturaDeFuncoesAusente(erro: { code?: string | null }): boolean {
  return ["42P01", "PGRST205", "PGRST202"].includes(erro.code ?? "");
}

export function mensagemErroFuncoes(erro: unknown): string {
  if (erro instanceof Error) return erro.message || "Erro desconhecido ao consultar funções.";
  if (erro && typeof erro === "object") {
    const e = erro as { status?: unknown; code?: unknown; message?: unknown };
    const codigo =
      typeof e.status === "number" ? `HTTP ${e.status}` : typeof e.code === "string" ? e.code : "";
    const mensagem = typeof e.message === "string" ? e.message : "Erro ao consultar funções.";
    return [codigo, mensagem].filter(Boolean).join(": ");
  }
  return "Não foi possível consultar as funções. Verifique a conexão.";
}
