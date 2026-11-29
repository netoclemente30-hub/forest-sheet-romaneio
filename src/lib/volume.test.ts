import { describe, it, expect } from "vitest";
import { volumeTora, comVolumeMedido, exigirCubagem, medidasCompletas } from "./volume";

describe("volumeTora", () => {
  it("bate com a planilha (plaqueta 1: 73/68, 67/62, 7,6 m)", () => {
    // ((PI*(0.705/2)^2 + PI*(0.645/2)^2)/2)*7.6
    expect(volumeTora({ d_topo1: 73, d_topo2: 68, d_pe1: 67, d_pe2: 62, comprimento: 7.6 })).toBe(2.725);
  });
  it("diâmetro faltando conta como zero naquela ponta", () => {
    expect(volumeTora({ d_topo1: 0, d_topo2: 68, d_pe1: 0, d_pe2: 0, comprimento: 7 })).toBe(0);
  });
});

const medidas = { d_topo1: 67, d_topo2: 58, d_pe1: 50, d_pe2: 53, comprimento: 5.2 };
it("corrige volume antigo usando df1 a df4 e comprimento físico", () => {
  expect(comVolumeMedido({ ...medidas, volume: 1.2682, empresa_id: "RMS", plaqueta: 1686 }))
    .toMatchObject({ volume: 1.3393, empresa_id: "RMS", plaqueta: 1686, comprimento: 5.2 });
});
it("bloqueia documento divergente sem alterar o registro", () => {
  const t = { ...medidas, volume: 1.2682, plaqueta: 1686 };
  expect(() => exigirCubagem([t])).toThrow(/1686/);
  expect(t.volume).toBe(1.2682);
  expect(() => exigirCubagem([{ ...t, volume: 1.3393 }])).not.toThrow();
});
it("preserva saldo sem medidas e rejeita medidas não finitas como base de cálculo", () => {
  expect(comVolumeMedido({ volume: 2.5, d_topo1: null }).volume).toBe(2.5);
  expect(medidasCompletas({ ...medidas, d_topo1: Infinity })).toBe(false);
});
