import { ErroFiscal } from "./fiscal-spedy.core";
import { erroCubagem, type CubagemTora } from "./volume";

/** Fresh company-scoped source read, before external emission or send lock. */
export function conferirCubagemFiscal(toras: readonly CubagemTora[], quantidade: number, nota: unknown): void {
  const erro = erroCubagem(toras);
  if (erro) throw new ErroFiscal("cubagem_divergente", erro);
  if (!toras.length || toras.length !== quantidade) throw new ErroFiscal("carga_divergente", "Confira as toras do romaneio antes de emitir.");
  const itens = nota && typeof nota === "object" && "itens" in nota ? nota.itens : null;
  if (!Array.isArray(itens) || !itens.length) throw new ErroFiscal("carga_divergente", "Importe novamente o romaneio antes de emitir.");
  let total = 0;
  for (const item of itens) {
    if (!item || typeof item !== "object" || typeof item.quantidade !== "number" || !Number.isFinite(item.quantidade) || item.quantidade <= 0 || String(item.unidade).toUpperCase() !== "M3") {
      throw new ErroFiscal("carga_divergente", "Confira as quantidades em m³ dos itens deste romaneio.");
    }
    total += item.quantidade;
  }
  const atual = toras.reduce((s, t) => s + Number(t.volume), 0);
  if (!Number.isFinite(atual) || Math.abs(total - atual) > 0.00005) {
    throw new ErroFiscal("carga_divergente", "O volume da nota não coincide com o romaneio atual. Importe novamente a carga e confira antes de emitir.");
  }
}