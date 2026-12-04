import { expect, it } from "vitest";
import {
  candidatasOrigem,
  resumoOrigens,
  sugerirOrigens,
  usosDasToras,
  type ToraOrigem,
} from "./toras-origem-pacote";

const tora = (
  plaqueta: number,
  serrada_em: string | null,
  extra: Partial<ToraOrigem> = {},
): ToraOrigem => ({
  publico_id: `t${plaqueta}`,
  empresa_id: "e1",
  plaqueta,
  arvore: plaqueta,
  secao: null,
  autex: "A1",
  especie: "Cupiúba",
  serrada_em,
  volume: 1.5,
  ...extra,
});
const toras = [
  tora(3, "2026-03-01T10:00:00Z"),
  tora(1, "2026-01-01T10:00:00Z"),
  tora(2, "2026-02-01T10:00:00Z", { especie: "Jatobá" }),
  tora(4, null),
  tora(5, "2025-12-01T10:00:00Z", { empresa_id: "e2" }),
  tora(6, "2026-01-01T10:00:00Z", { autex: "A2" }),
];
const pacotes = [
  { id: "p1", empresa_id: "e1", toras_origem: ["t3"] },
  { id: "p2", empresa_id: "e2", toras_origem: ["t1"] },
  { id: "p3", empresa_id: "e1", toras_origem: ["t3", "t1"] },
];

it("lista só toras já serradas da empresa, das mais antigas para as mais novas", () => {
  const lista = candidatasOrigem(toras, "e1", usosDasToras(pacotes, "e1"));
  expect(lista.map((t) => t.plaqueta)).toEqual([1, 6, 2, 3]);
});
it("conta vínculos de outros pacotes da mesma empresa e ignora o pacote em edição", () => {
  expect(usosDasToras(pacotes, "e1").get("t3")).toBe(2);
  expect(usosDasToras(pacotes, "e1", "p3").get("t3")).toBe(1);
  expect(usosDasToras(pacotes, "e1", "p3").get("t1")).toBeUndefined();
});
it("filtra por espécie, AUTEX, disponibilidade e busca", () => {
  const usos = usosDasToras(pacotes, "e1");
  expect(candidatasOrigem(toras, "e1", usos, { especie: "jatobá" }).map((t) => t.plaqueta)).toEqual(
    [2],
  );
  expect(candidatasOrigem(toras, "e1", usos, { autex: "a2" }).map((t) => t.plaqueta)).toEqual([6]);
  expect(
    candidatasOrigem(toras, "e1", usos, { disponibilidade: "livres" }).map((t) => t.plaqueta),
  ).toEqual([6, 2]);
  expect(
    candidatasOrigem(toras, "e1", usos, { disponibilidade: "vinculadas" }).map((t) => t.plaqueta),
  ).toEqual([1, 3]);
  expect(
    candidatasOrigem(toras, "e1", usos, { busca: "plaqueta 3" }).map((t) => t.plaqueta),
  ).toEqual([3]);
});
it("sugere apenas toras livres da espécie e AUTEX do pacote, sem aplicar sozinho", () => {
  const lista = candidatasOrigem(toras, "e1", usosDasToras(pacotes, "e1", "p3"));
  expect(sugerirOrigens(lista, ["cupiúba"], "A1")).toEqual(["t1"]);
  expect(sugerirOrigens(lista, ["Cupiúba"], "")).toEqual(["t1", "t6"]);
  expect(sugerirOrigens(lista, [], "A1")).toEqual([]);
});
it("a mesma tora em vários pacotes conta uma vez e não duplica volume", () => {
  expect(resumoOrigens(toras, "e1", ["t1", "t1", "t3"])).toEqual({
    quantidade: 2,
    encontradas: 2,
    volume: 3,
  });
  expect(resumoOrigens(toras, "e1", ["t5"])).toEqual({ quantidade: 1, encontradas: 0, volume: 0 });
});
