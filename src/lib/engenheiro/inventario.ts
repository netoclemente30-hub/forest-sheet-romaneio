import { z } from "zod";
import { dapPorCap } from "./coleta";
import { dentro, type Coordenada } from "./gis";
import type { Polygon, MultiPolygon } from "geojson";

const positivo = z.number().finite().positive();
export const especieSchema = z
  .object({
    codigo: z.string().trim().min(1),
    nomePopular: z.string().trim().min(1),
    nomeCientifico: z.string().trim().min(1),
    dmcCm: positivo,
    fatorForma: positivo,
    // Safe parameterized power equation: a * DAP(cm)^b * H(m)^c. Never eval code.
    equacaoVolume: z
      .object({ a: positivo, b: z.number().finite(), c: z.number().finite() })
      .optional(),
    statusLegal: z.enum(["COMERCIAL", "PROIBIDA_IMUNE", "RARA"]),
  })
  .strict();
export type Especie = z.infer<typeof especieSchema>;
// Field observations are independent of the forest classification (destinacao) and may be combined.
export const OBSERVACOES = ["OCO", "CIPO", "CAIDA_EMPLAQUETADA", "MEDIDA_BAIXA"] as const;
export type Observacao = (typeof OBSERVACOES)[number];
export const ROTULO_OBSERVACAO: Record<Observacao, string> = {
  OCO: "Oco",
  CIPO: "Cipó",
  CAIDA_EMPLAQUETADA: "Árvore caída (emplaquetada)",
  MEDIDA_BAIXA: "Medida baixa (DAP manual)",
};
export const CLASSIFICACOES = ["CORTE", "PORTA_SEMENTE", "REMANESCENTE", "PROIBIDA_APP"] as const;
export const ROTULO_CLASSIFICACAO: Record<(typeof CLASSIFICACOES)[number], string> = {
  CORTE: "Corte",
  PORTA_SEMENTE: "Porta-semente",
  REMANESCENTE: "Remanescente",
  PROIBIDA_APP: "Proibida / APP",
};
export const censoSchema = z
  .object({
    ut: z.string().trim().min(1),
    faixaPicada: z.string().trim().min(1),
    numeroArvore: z.string().trim().min(1),
    especieId: z.string().trim().min(1),
    dapCm: positivo.optional(),
    capCm: positivo.optional(),
    alturaComercialM: positivo,
    qualidadeFuste: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    cipos: z.boolean(),
    ocoAparente: z.boolean(),
    // Optional so drafts saved before these fields existed stay valid.
    observacoes: z.array(z.enum(OBSERVACOES)).max(OBSERVACOES.length).optional(),
    plaqueta: z.string().trim().min(1).max(40).optional(),
    alturaMedicaoM: positivo.max(1.3).optional(),
    destinacao: z.enum(CLASSIFICACOES),
    latitude: z.number().finite().min(-90).max(90),
    longitude: z.number().finite().min(-180).max(180),
  })
  .strict()
  .superRefine((a, ctx) => {
    if (!a.dapCm && !a.capCm) ctx.addIssue({ code: "custom", message: "Informe CAP ou DAP." });
    if (a.dapCm && a.capCm && Math.abs(a.dapCm - dapPorCap(a.capCm)) > 0.01)
      ctx.addIssue({ code: "custom", message: "CAP e DAP incompatíveis." });
    const obs = a.observacoes ?? [];
    if (new Set(obs).size !== obs.length)
      ctx.addIssue({ code: "custom", message: "Observação repetida." });
    if (obs.includes("CAIDA_EMPLAQUETADA") && !a.plaqueta)
      ctx.addIssue({ code: "custom", message: "Árvore caída exige o número da plaqueta." });
    if (a.plaqueta && !obs.includes("CAIDA_EMPLAQUETADA"))
      ctx.addIssue({
        code: "custom",
        message: "Plaqueta só se aplica a árvore caída emplaquetada.",
      });
    if (obs.includes("MEDIDA_BAIXA") && !a.dapCm)
      ctx.addIssue({ code: "custom", message: "Medida baixa exige o DAP informado manualmente." });
    if (a.alturaMedicaoM && !obs.includes("MEDIDA_BAIXA"))
      ctx.addIssue({ code: "custom", message: "Altura de medição só se aplica a medida baixa." });
  });
/** All observations of a tree, merging the legacy cipó/oco flags with the list. */
export function observacoesDe(
  a: Pick<Censo, "cipos" | "ocoAparente" | "observacoes">,
): Observacao[] {
  const marcadas = new Set<Observacao>(a.observacoes ?? []);
  if (a.ocoAparente) marcadas.add("OCO");
  if (a.cipos) marcadas.add("CIPO");
  return OBSERVACOES.filter((o) => marcadas.has(o));
}
export type Censo = z.infer<typeof censoSchema>;
export function medidas(dapCm: number, alturaM: number, especie: Especie) {
  positivo.parse(dapCm);
  positivo.parse(alturaM);
  especieSchema.parse(especie);
  const areaBasal = (Math.PI * (dapCm / 100) ** 2) / 4;
  const eq = especie.equacaoVolume;
  const volume = eq
    ? eq.a * dapCm ** eq.b * alturaM ** eq.c
    : areaBasal * alturaM * especie.fatorForma;
  if (!Number.isFinite(volume) || volume <= 0) throw new Error("Equação produziu volume inválido.");
  return { dapCm, areaBasal, volume };
}
export function chaveArvore(a: Pick<Censo, "ut" | "numeroArvore">) {
  const numero = a.numeroArvore
    .trim()
    .toUpperCase()
    .replace(/^0+(?=\d)/, "");
  return JSON.stringify([a.ut.trim(), numero]);
}
export function avaliarArvore(
  entrada: Censo,
  especie: Especie,
  app: (Polygon | MultiPolygon)[],
  ut: (Polygon | MultiPolygon)[],
) {
  const a = censoSchema.parse(entrada);
  especieSchema.parse(especie);
  if (a.especieId !== especie.codigo) throw new Error("Espécie incompatível.");
  const dapCm = a.dapCm ?? dapPorCap(a.capCm!);
  const alertas: string[] = [];
  let destinacao = a.destinacao;
  if (!ut.length) {
    alertas.push("Limite da UT não cadastrado");
    destinacao = "REMANESCENTE";
  } else if (!dentro(a as Coordenada, ut)) {
    alertas.push("Fora da UT");
    destinacao = "REMANESCENTE";
  }
  if (especie.statusLegal === "RARA") {
    alertas.push("Espécie rara: revisão técnica necessária");
    destinacao = "REMANESCENTE";
  }
  if (dapCm < especie.dmcCm) {
    alertas.push("Abaixo do DMC configurado");
    destinacao = "REMANESCENTE";
  }
  if (especie.statusLegal === "PROIBIDA_IMUNE") {
    alertas.push("Espécie proibida/imune");
    destinacao = "PROIBIDA_APP";
  }
  if (dentro(a, app)) {
    alertas.push("Árvore em APP (inclui borda)");
    destinacao = "PROIBIDA_APP";
  }
  return { ...a, destinacao, alertas, ...medidas(dapCm, a.alturaComercialM, especie) };
}
