import { DofRomaneio } from "@/components/DofRomaneio";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { comCache } from "@/lib/offline/cache";
import { autorizacaoConfirmada, notasDoRomaneio, type NotaVinculada } from "@/lib/nfe-romaneio";

export function NotaFiscalRomaneio({ empresa, id, podeEditarDof }: { empresa: string; id: string; podeEditarDof: boolean }) {
  const consulta = useQuery({
    queryKey: ["nfe-romaneio", empresa, id], networkMode: "always",
    queryFn: () => comCache<NotaVinculada>(`nfe-romaneio:${id}`, async () => {
      const { data, error } = await supabase.from("fiscal_documentos")
        .select("id,empresa_id,origem,numero,serie,status,ambiente,mensagem")
        .eq("empresa_id", empresa).eq("origem", `toras/${id}`).order("criado_em", { ascending: false });
      if (error) throw error;
      return notasDoRomaneio(data, empresa, id);
    }, empresa),
  });
  return <section className="rounded-xl border bg-card p-3" aria-label="Notas fiscais vinculadas">
    <h2 className="font-semibold">NF-e vinculada ao romaneio</h2>
    {consulta.isLoading ? <p className="text-sm text-muted-foreground">Consultando nota fiscal…</p>
      : consulta.isError ? <p role="alert" className="text-sm text-destructive">Não foi possível consultar a nota fiscal desta empresa.</p>
      : !consulta.data?.length ? <p className="text-sm text-muted-foreground">Nenhuma nota disponível na consulta atual. Sem conexão, a nota pode ainda não ter sido salva neste aparelho.</p>
      : <ul className="space-y-1 text-sm">{consulta.data.map(n => <li key={n.id}>
        {autorizacaoConfirmada(n) ? <>NF-e autorizada nº <strong>{n.numero}</strong>{n.serie ? ` · Série ${n.serie}` : ""}</>
          : n.mensagem?.startsWith("ALERTA:") ? <>Situação fiscal exige conferência: {n.mensagem}</>
          : n.status === "canceled" ? <>NF-e cancelada{n.numero ? ` · nº ${n.numero}` : ""}</>
          : <>Nota fiscal: {n.status === "authorized" ? "autorizada; número ainda não informado" : "não confirmada como autorizada"}</>}
        {n.ambiente === "homologacao" || n.ambiente === "development" || n.ambiente === "sandbox" ? " · Homologação (sem valor fiscal)" : ` · Ambiente: ${n.ambiente}`}
      </li>)}</ul>}
    <p className="mt-1 text-xs text-muted-foreground">Dados da última consulta; a situação pode mudar. Atualize com internet para conferir.</p>
    <DofRomaneio empresa={empresa} id={id} podeEditar={podeEditarDof} autorizada={(consulta.data ?? []).some(n => n.status === "authorized" && !n.mensagem?.startsWith("ALERTA:"))} />
  </section>;
}
