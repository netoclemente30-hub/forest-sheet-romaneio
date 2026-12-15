import { estimarInssEmpregado } from "./inss-competencia";

export type VinculoFolha = "clt" | "aprendiz" | "outro" | "nao_informado";
/** Estimativa sobre a base informada; encargos devem ser conferidos pelo contador. */
export function estimarEncargosFolha(
  baseCentavos: number,
  competencia: string,
  vinculo: VinculoFolha,
) {
  if (!Number.isSafeInteger(baseCentavos) || baseCentavos < 0)
    throw new Error("Base salarial inválida.");
  if (vinculo === "nao_informado" || vinculo === "outro")
    return { inssCentavos: null, fgtsCentavos: null, exigeConferencia: true };
  const inssCentavos = estimarInssEmpregado(baseCentavos, competencia);
  return {
    inssCentavos,
    fgtsCentavos: Number(
      (BigInt(baseCentavos) * BigInt(vinculo === "aprendiz" ? 2 : 8) + 50n) / 100n,
    ),
    exigeConferencia: inssCentavos === null,
  };
}
