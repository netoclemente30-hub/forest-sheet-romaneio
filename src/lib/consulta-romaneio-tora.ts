import type { Romaneio, Tora } from "./data";

/** Só aceita o vínculo explícito e registros da empresa ativa. */
export function consultarRomaneioDaTora(
  tora: Pick<Tora, "carregada" | "romaneio_id" | "empresa_id">,
  romaneios: Pick<Romaneio, "id" | "empresa_id">[],
  empresa: string | null,
  podeConsultar: boolean,
  online: boolean,
): { id: string } | { erro: string } {
  if (!podeConsultar) return { erro: "Seu cargo não tem permissão para consultar este romaneio." };
  if (!empresa || tora.empresa_id !== empresa) return { erro: "Selecione a empresa da tora para consultar o romaneio." };
  if (!tora.carregada || !tora.romaneio_id) return { erro: "O romaneio desta tora não foi localizado." };
  if (romaneios.some((r) => r.id === tora.romaneio_id && r.empresa_id === empresa)) return { id: tora.romaneio_id };
  return { erro: online ? "Romaneio não localizado ou indisponível para esta empresa." : "Romaneio não disponível neste aparelho. Conecte-se para buscá-lo." };
}
