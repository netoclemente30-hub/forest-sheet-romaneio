import { expect, it } from "vitest";
import { conferirCubagemFiscal } from "./fiscal-cubagem";
const tora = { plaqueta: 1686, d_topo1: 67, d_topo2: 58, d_pe1: 50, d_pe2: 53, comprimento: 5.2, volume: 1.3393 };
const nota = (quantidade: number) => ({ itens: [{ quantidade, unidade: "M3" }] });
it("aceita volume florestal atual e bloqueia rascunho com volume antigo", () => {
  expect(() => conferirCubagemFiscal([tora], 1, nota(1.3393))).not.toThrow();
  expect(() => conferirCubagemFiscal([tora], 1, nota(1.2682))).toThrow(/Importe novamente/);
});
it("bloqueia origem divergente e tora ausente sem corrigir dados silenciosamente", () => {
  expect(() => conferirCubagemFiscal([{ ...tora, volume: 1.2682 }], 1, nota(1.2682))).toThrow(/1686/);
  expect(() => conferirCubagemFiscal([], 1, nota(1.3393))).toThrow(/Confira/);
});