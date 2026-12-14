import { supabase } from "@/integrations/supabase/client";
import { comCache, lerCache } from "@/lib/offline/cache";
import type { DofHistorico, DofRomaneio } from "./dof-romaneio";

export async function consultarDofs(empresa: string) {
  const dados = await comCache<DofRomaneio>("dof-romaneios", async () => {
    const tabela = supabase.from("dof_romaneio" as never) as unknown as { select: (s: string) => { eq: (k: string, v: string) => { order: (k: string) => { range: (from: number, to: number) => Promise<{data: DofRomaneio[] | null; error: { message: string } | null}> } } } };
    const todos: DofRomaneio[] = [];
    for (let inicio = 0; ; inicio += 500) {
      const { data, error } = await tabela.select("empresa_id,romaneio_id,numero,alterado_em,alterado_por").eq("empresa_id", empresa).order("romaneio_id").range(inicio, inicio + 499);
      if (error) throw error;
      todos.push(...(data ?? []).filter(d => d.empresa_id === empresa));
      if ((data?.length ?? 0) < 500) break;
    }
    return todos;
  }, empresa);
  return { dados, disponivel: (await lerCache<DofRomaneio>("dof-romaneios", empresa)) !== null };
}
export async function consultarHistoricoDof(empresa: string, id: string) {
  return comCache<DofHistorico>(`dof-historico:${id}`, async () => {
    const tabela = supabase.from("dof_romaneio_historico" as never) as unknown as { select: (s: string) => { eq: (k: string, v: string) => { eq: (k: string, v: string) => { order: (k: string, o: {ascending: boolean}) => Promise<{data: DofHistorico[] | null; error: {message: string} | null}> } } } };
    const { data, error } = await tabela.select("operacao_id,empresa_id,romaneio_id,anterior,novo,usuario_id,alterado_em").eq("empresa_id", empresa).eq("romaneio_id", id).order("alterado_em", { ascending: false });
    if (error) throw error;
    return (data ?? []).filter(d => d.empresa_id === empresa && d.romaneio_id === id);
  }, empresa);
}
