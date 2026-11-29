import { expect, it } from "vitest";
import { criarFila, type ItemFila } from "./fila";

it("grava e reabre cubagem correta offline, mantendo empresa, ID e auditoria na correção", async () => {
  const rows = new Map<string, ItemFila>();
  const f = criarFila({ all: async () => [...rows.values()], put: async i => { rows.set(i.id, structuredClone(i)); }, del: async id => { rows.delete(id); } });
  const log = { acao: "Tora lançada", detalhe: "1686", criado_em: "2026-11-28T18:39:00Z", user_email: null, lat: null, lng: null };
  const dados = { empresa_id: "RMS", plaqueta: 1686, d_topo1: 67, d_topo2: 58, d_pe1: 50, d_pe2: 53, comprimento: 5.2, volume: 1.2682 };
  const salvo = await f.enfileirar({ tipo: "tora_insert", dados, log });
  expect(rows.get(salvo.id)?.op).toMatchObject({ dados: { ...dados, volume: 1.3393 }, log });
  await f.substituir(salvo.id, { tipo: "tora_insert", dados: { ...dados, d_pe2: 46 }, log });
  expect((await f.listar())[0]).toMatchObject({ id: salvo.id, op: { dados: { empresa_id: "RMS", volume: 1.2682, d_pe2: 46 }, log } });
  await expect(f.substituir(salvo.id, { tipo: "tora_insert", dados: { ...dados, empresa_id: "RJ" }, log })).rejects.toThrow(/empresa/);
});