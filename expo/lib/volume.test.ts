import { expect, test } from "bun:test";

import { fmtM3, volumeTora } from "./volume";

test("Smalian: pontas iguais de 50 cm e 4 m dão 0,7854 m³", () => {
  expect(volumeTora({ dTopo1: 50, dTopo2: 50, dPe1: 50, dPe2: 50, comprimento: 4 })).toBe(0.7854);
});

test("Smalian usa a média das áreas das duas pontas", () => {
  expect(volumeTora({ dTopo1: 40, dTopo2: 40, dPe1: 60, dPe2: 60, comprimento: 5 })).toBe(1.021);
});

test("sem uma das medidas de ponta, a área dessa ponta é zero", () => {
  expect(volumeTora({ dTopo1: 0, dTopo2: 50, dPe1: 50, dPe2: 50, comprimento: 4 })).toBe(0.3927);
});

test("volume em quatro casas com vírgula e ponto de milhar", () => {
  expect(fmtM3(1234.5)).toBe("1.234,5000");
});
