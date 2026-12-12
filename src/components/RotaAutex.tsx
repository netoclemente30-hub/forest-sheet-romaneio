import { useState } from 'react';
import { toast } from 'sonner';
import { fila } from '@/lib/offline/fila';
import { capturarLog } from '@/lib/registro';
import type { AutexComRota } from '@/lib/rota-autex';
import { Button } from './ui/button';

export function RotaAutex({ autex, podeEditar }: { autex: AutexComRota; podeEditar: boolean }) {
  const [rascunho, setRascunho] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  async function salvar() {
    if (!podeEditar || salvando) return;
    setSalvando(true);
    try {
      const log = await capturarLog('Rota padrão da AUTEX', `AUTEX ${autex.numero}`);
      await fila().enfileirar({ tipo: 'campo_update', tabela: 'autex', chave: 'numero', alvo: autex.numero, empresa_id: autex.empresa_id, dados: { rota_padrao: rascunho ?? autex.rota_padrao ?? '' }, log });
      toast.success('Rota guardada no aparelho. Será compartilhada após a sincronização.');
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Não foi possível salvar a rota.'); }
    finally { setSalvando(false); }
  }
  return <section className="rounded-xl border bg-card p-3 space-y-2"><label className="block font-semibold">Rota padrão desta AUTEX<textarea aria-label="Rota padrão desta AUTEX" className="mt-2 min-h-24 w-full rounded border bg-background p-2 font-normal" maxLength={2000} disabled={!podeEditar || salvando} value={rascunho ?? autex.rota_padrao ?? ''} onChange={e => setRascunho(e.target.value)} /></label><p className="text-xs text-muted-foreground">Compartilhada com a empresa. Preenche novos romaneios desta AUTEX; cargas já salvas mantêm sua rota.</p>{podeEditar && <Button disabled={salvando} onClick={() => void salvar()}>Salvar rota padrão</Button>}</section>;
}
