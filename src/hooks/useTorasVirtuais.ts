import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { buscarVirtuais, projetarVirtuais } from '@/lib/toras-virtuais-sync';
import { useFilaOffline } from './useFilaOffline';

export function useTorasVirtuais(empresa: string | null | undefined, autex?: string) {
  const qc = useQueryClient();
  const fila = useFilaOffline();
  const query = useQuery({ queryKey: ['toras-virtuais', empresa], enabled: !!empresa, networkMode: 'always',
    // Postgres Changes cannot filter DELETE events; polling also reconciles deletions.
    queryFn: () => buscarVirtuais(empresa!), refetchInterval: 30000 });
  useEffect(() => {
    if (!empresa) return;
    const canal = supabase.channel(`toras-virtuais:${empresa}:${autex ?? 'todas'}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'toras_virtuais', filter: `company_id=eq.${empresa}` },
        () => { void qc.invalidateQueries({ queryKey: ['toras-virtuais', empresa] }); }).subscribe();
    return () => { void supabase.removeChannel(canal); };
  }, [empresa, autex, qc]);
  const toras = empresa ? projetarVirtuais(query.data ?? [], fila.itens, empresa).filter(t => !autex || t.autex === autex) : [];
  return { ...query, toras };
}
