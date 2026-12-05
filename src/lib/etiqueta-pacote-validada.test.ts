import { afterEach, expect, it, vi } from "vitest";
import {
  ErroQrPacote,
  lerEtiquetaValidada,
  validarQrPacote,
  type DepsQrPacote,
} from "./etiqueta-pacote-validada";
import { gerarEtiquetasPacotesPdf, qrPacote } from "./etiqueta-pacote-pdf";
import type { PacoteSerrado } from "./madeira-serrada";
import type { FichaSerrada } from "./rastreabilidade-serrada";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

const EMPRESA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OUTRA = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ID = "11111111-1111-4111-8111-111111111111";
const TOKEN = "22222222-2222-4222-8222-222222222222";
const item = {
  id: "i1",
  pacote_id: ID,
  empresa_id: EMPRESA,
  especie: "Cupiúba",
  tipo_peca: "Viga",
  grossura: 5,
  largura: 15,
  distribuicao_pecas: { "6.0": 10 },
  total_pecas: 10,
  volume_m3: 0.45,
};
const pacote = {
  id: ID,
  empresa_id: EMPRESA,
  numero: "25",
  autex: "A1",
  data: "2026-11-08",
  observacoes: "",
  created_at: "",
  carga_id: null,
  toras_origem: [],
  crv_percentual: null,
  pmfs: null,
  poa: null,
  publico_id: null,
  itens: [item],
} as unknown as PacoteSerrado;
const ficha = (extra: Partial<FichaSerrada["pacotes"][number]> = {}): FichaSerrada => ({
  tipo: "pacote",
  numero: "25",
  data: "2026-11-08",
  empresa: null,
  pacotes: [
    {
      numero: "25",
      data: "2026-11-08",
      autex: "A1",
      pmfs: null,
      poa: null,
      crv_percentual: null,
      itens: [{ ...item, nome_cientifico: null }],
      toras: [],
      ...extra,
    },
  ],
});
const deps = (d: Partial<DepsQrPacote> = {}) => {
  const base = {
    online: vi.fn<DepsQrPacote["online"]>(() => true),
    publicar: vi.fn<DepsQrPacote["publicar"]>(async () => TOKEN),
    consultar: vi.fn<DepsQrPacote["consultar"]>(async () => ficha()),
  };
  return Object.assign(base, d) as typeof base;
};
const motivo = async (p: Promise<unknown>) => {
  const e = await p.then(
    () => null,
    (x: unknown) => x,
  );
  expect(e).toBeInstanceOf(ErroQrPacote);
  return (e as ErroQrPacote).motivo;
};

afterEach(() => localStorage.clear());

it("online: publica a ficha, confere a consulta pública e só então libera e guarda a etiqueta", async () => {
  const d = deps();
  const r = await validarQrPacote(EMPRESA, pacote, true, d);
  expect(d.publicar).toHaveBeenCalledWith(EMPRESA, ID);
  expect(d.consultar).toHaveBeenCalledWith(TOKEN, expect.any(AbortSignal));
  expect(d.publicar.mock.invocationCallOrder[0]).toBeLessThan(
    d.consultar.mock.invocationCallOrder[0] ?? 0,
  );
  expect(r).toMatchObject({ publicoId: TOKEN, empresa: EMPRESA, armazenada: true });
  expect(qrPacote(r.pacote)).toMatch(new RegExp(`/t/serrada/${TOKEN}$`));
  expect(lerEtiquetaValidada(EMPRESA, ID)?.publicoId).toBe(TOKEN);
});

it("offline: bloqueia sem chamar o servidor e não gera QR nem etiqueta", async () => {
  const d = deps({ online: vi.fn(() => false) });
  expect(await motivo(validarQrPacote(EMPRESA, pacote, true, d))).toBe("offline");
  expect(d.publicar).not.toHaveBeenCalled();
  expect(d.consultar).not.toHaveBeenCalled();
  expect(lerEtiquetaValidada(EMPRESA, ID)).toBeNull();
  await expect(
    gerarEtiquetasPacotesPdf([{ pacote }], { largura: 100, altura: 70 }),
  ).rejects.toThrow(/indisponível/);
});

it("pacote ainda na fila (não sincronizado ou com erro) não gera QR", async () => {
  const d = deps();
  expect(await motivo(validarQrPacote(EMPRESA, { ...pacote, fila_id: "f1" }, true, d))).toBe(
    "pendente",
  );
  expect(
    await motivo(
      validarQrPacote(EMPRESA, { ...pacote, fila_id: "f1", erro_fila: "duplicado" }, true, d),
    ),
  ).toBe("pendente");
  expect(d.publicar).not.toHaveBeenCalled();
});

it("falha do servidor na publicação bloqueia e não consulta nem guarda nada", async () => {
  const rede = deps({ publicar: vi.fn().mockRejectedValue(new TypeError("Failed to fetch")) });
  expect(await motivo(validarQrPacote(EMPRESA, pacote, true, rede))).toBe("offline");
  const recusa = deps({
    publicar: vi.fn().mockRejectedValue({ message: "Empresa ou cargo não autorizado" }),
  });
  await expect(validarQrPacote(EMPRESA, pacote, true, recusa)).rejects.toThrow(
    /Empresa ou cargo não autorizado/,
  );
  expect(recusa.consultar).not.toHaveBeenCalled();
  expect(lerEtiquetaValidada(EMPRESA, ID)).toBeNull();
});

it("código público inválido ou igual ao id local nunca vira QR", async () => {
  for (const devolvido of [null, "abc", ID, ID.toUpperCase()]) {
    const d = deps({ publicar: vi.fn(async () => devolvido as unknown) });
    expect(await motivo(validarQrPacote(EMPRESA, pacote, true, d))).toBe("publicacao");
    expect(d.consultar).not.toHaveBeenCalled();
  }
  expect(lerEtiquetaValidada(EMPRESA, ID)).toBeNull();
});

it("falha, ausência ou divergência da consulta pública bloqueia a etiqueta", async () => {
  const fora = deps({ consultar: vi.fn().mockRejectedValue(new Error("500")) });
  expect(await motivo(validarQrPacote(EMPRESA, pacote, true, fora))).toBe("consulta");
  const vazia = deps({ consultar: vi.fn(async () => null) });
  expect(await motivo(validarQrPacote(EMPRESA, pacote, true, vazia))).toBe("consulta");
  const outroNumero = deps({ consultar: vi.fn(async () => ficha({ numero: "26" })) });
  expect(await motivo(validarQrPacote(EMPRESA, pacote, true, outroNumero))).toBe("divergente");
  const outrasPecas = deps({
    consultar: vi.fn(async () =>
      ficha({ itens: [{ ...item, nome_cientifico: null, total_pecas: 9 }] }),
    ),
  });
  expect(await motivo(validarQrPacote(EMPRESA, pacote, true, outrasPecas))).toBe("divergente");
  const carga = deps({ consultar: vi.fn(async () => ({ ...ficha(), tipo: "carga" as const })) });
  expect(await motivo(validarQrPacote(EMPRESA, pacote, true, carga))).toBe("divergente");
  expect(lerEtiquetaValidada(EMPRESA, ID)).toBeNull();
});

it("tentar novamente reutiliza o mesmo pacote e o mesmo código, sem criar outro", async () => {
  const consultar = vi
    .fn<DepsQrPacote["consultar"]>()
    .mockRejectedValueOnce(new Error("timeout"))
    .mockResolvedValue(ficha());
  const d = deps({ consultar });
  expect(await motivo(validarQrPacote(EMPRESA, pacote, true, d))).toBe("consulta");
  const a = await validarQrPacote(EMPRESA, pacote, true, d);
  const b = await validarQrPacote(EMPRESA, { ...pacote, publico_id: TOKEN }, true, d);
  expect(a.publicoId).toBe(TOKEN);
  expect(b.publicoId).toBe(TOKEN);
  expect(d.publicar.mock.calls).toEqual([
    [EMPRESA, ID],
    [EMPRESA, ID],
    [EMPRESA, ID],
  ]);
});

it("dois toques simultâneos fazem uma única publicação", async () => {
  const d = deps();
  const [a, b] = await Promise.all([
    validarQrPacote(EMPRESA, pacote, true, d),
    validarQrPacote(EMPRESA, pacote, true, d),
  ]);
  expect(d.publicar).toHaveBeenCalledTimes(1);
  expect(a.publicoId).toBe(b.publicoId);
});

it("isolamento: pacote de outra empresa é recusado antes da rede e a cópia guardada não vaza", async () => {
  const d = deps();
  expect(await motivo(validarQrPacote(OUTRA, pacote, true, d))).toBe("empresa");
  expect(d.publicar).not.toHaveBeenCalled();
  await validarQrPacote(EMPRESA, pacote, true, d);
  expect(lerEtiquetaValidada(OUTRA, ID)).toBeNull();
  const chave = Object.keys(localStorage).find((k) => k.startsWith("etiqueta-pacote-validada"));
  localStorage.setItem(
    `etiqueta-pacote-validada:v1:${OUTRA}:${ID}`,
    localStorage.getItem(chave ?? "") ?? "",
  );
  expect(lerEtiquetaValidada(OUTRA, ID)).toBeNull();
});

it("reimpressão offline usa só a etiqueta já validada, com o mesmo QR e sem falar com o servidor", async () => {
  const d = deps();
  const validada = await validarQrPacote(EMPRESA, pacote, true, d);
  d.publicar.mockClear();
  d.consultar.mockClear();
  const guardada = lerEtiquetaValidada(EMPRESA, ID);
  expect(guardada?.publicoId).toBe(validada.publicoId);
  const doc = await gerarEtiquetasPacotesPdf([{ pacote: guardada!.pacote }], {
    largura: 100,
    altura: 70,
  });
  expect(doc.getNumberOfPages()).toBe(1);
  expect(qrPacote(guardada!.pacote)).toBe(qrPacote(validada.pacote));
  expect(d.publicar).not.toHaveBeenCalled();
  expect(d.consultar).not.toHaveBeenCalled();
  // Código atual do servidor diferente do guardado: a cópia antiga não é usada.
  expect(lerEtiquetaValidada(EMPRESA, ID, "33333333-3333-4333-8333-333333333333")).toBeNull();
  // Cópia adulterada com o id local no lugar do código público: recusada.
  const chave = Object.keys(localStorage).find((k) => k.startsWith("etiqueta-pacote-validada"));
  localStorage.setItem(
    chave ?? "",
    JSON.stringify({ ...guardada, publicoId: ID, pacote: { ...guardada!.pacote, publico_id: ID } }),
  );
  expect(lerEtiquetaValidada(EMPRESA, ID)).toBeNull();
});

it("sem permissão de publicar: só confere ficha já publicada, nunca publica", async () => {
  const d = deps();
  expect(await motivo(validarQrPacote(EMPRESA, pacote, false, d))).toBe("permissao");
  const r = await validarQrPacote(EMPRESA, { ...pacote, publico_id: TOKEN }, false, d);
  expect(r.publicoId).toBe(TOKEN);
  expect(d.publicar).not.toHaveBeenCalled();
});
