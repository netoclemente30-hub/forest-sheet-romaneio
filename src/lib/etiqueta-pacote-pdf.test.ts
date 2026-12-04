import { expect, it } from "vitest";
import { conteudoEtiquetaPacote, gerarEtiquetasPacotesPdf, qrPacote } from "./etiqueta-pacote-pdf";
import type { PacoteSerrado } from "./madeira-serrada";

const pacote: PacoteSerrado = {
  id: "11111111-1111-4111-8111-111111111111",
  empresa_id: "e1",
  numero: "25",
  autex: "AUTEX-1",
  data: "2026-11-08",
  observacoes: "",
  created_at: "",
  carga_id: null,
  toras_origem: [],
  crv_percentual: null,
  pmfs: null,
  poa: null,
  publico_id: null,
  itens: [
    {
      id: "i1",
      pacote_id: "p",
      empresa_id: "e1",
      especie: "Cupiúba",
      tipo_peca: "Viga",
      grossura: 5,
      largura: 15,
      distribuicao_pecas: { "6.0": 10, "5.5": 4 },
      total_pecas: 14,
      volume_m3: 0.615,
    },
    {
      id: "i2",
      pacote_id: "p",
      empresa_id: "e1",
      especie: "Cupiúba",
      tipo_peca: "Tábua",
      grossura: 2.5,
      largura: 20,
      distribuicao_pecas: { "3.0": 8 },
      total_pecas: 8,
      volume_m3: 0.12,
    },
  ],
};

it("mostra bitola, quantidades por comprimento, qualidade e totais gravados do pacote", () => {
  const c = conteudoEtiquetaPacote(pacote, " Primeira ");
  expect(c.bitolas[0]).toMatchObject({
    bitola: "5 × 15 cm",
    comprimentos: "5,5 m × 4 · 6,0 m × 10",
    pecas: 14,
  });
  expect(c.bitolas[1]).toMatchObject({ bitola: "2,5 × 20 cm", comprimentos: "3,0 m × 8" });
  expect(c).toMatchObject({
    numero: "25",
    especies: "Cupiúba",
    qualidade: "Primeira",
    pecas: 22,
    volume: 0.735,
    data: "08/11/2026",
  });
});
it("QR estável: usa o id do pacote offline e o código público depois de publicado", () => {
  expect(qrPacote(pacote)).toMatch(/\/t\/serrada\/11111111-1111-4111-8111-111111111111$/);
  expect(qrPacote(pacote)).toBe(qrPacote({ ...pacote }));
  expect(qrPacote({ ...pacote, publico_id: "22222222-2222-4222-8222-222222222222" })).toMatch(
    /\/t\/serrada\/22222222-2222-4222-8222-222222222222$/,
  );
});
it("gera uma página por pacote no tamanho físico exato da etiqueta em mm", async () => {
  const doc = await gerarEtiquetasPacotesPdf([{ pacote, qualidade: "Primeira" }, { pacote }], {
    largura: 100,
    altura: 70,
  });
  expect(doc.getNumberOfPages()).toBe(2);
  const mm = 72 / 25.4;
  expect(doc.internal.pageSize.getWidth()).toBeCloseTo(100, 3);
  expect(doc.internal.pageSize.getHeight()).toBeCloseTo(70, 3);
  expect(
    doc
      .output()
      .match(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/)
      ?.slice(1)
      .map(Number),
  ).toEqual([expect.closeTo(100 * mm, 1), expect.closeTo(70 * mm, 1)]);
  await expect(gerarEtiquetasPacotesPdf([{ pacote }], { largura: 10, altura: 70 })).rejects.toThrow(
    /inválido/,
  );
});
