import { useMemo, useRef, useState } from 'react';
import type { Arvore } from '@/lib/data';
import { simularArvoreEmPe, type ToraVirtual } from '@/lib/toras-virtuais';
import { fmtM3 } from '@/lib/volume';
import { Button } from './ui/button';
import { toast } from 'sonner';

export function SimularArvoresEmPe({ pendentes, empresa, percentual, pronto, salvar }: {
  pendentes: Arvore[]; empresa: string; percentual: number; pronto: boolean;
  salvar: (toras: ToraVirtual[]) => Promise<void>;
}) {
  const [sessao, setSessao] = useState<string[] | null>(null);
  const [visitadas, setVisitadas] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const trava = useRef(false);
  const porId = new Map(pendentes.map(a => [a.id, a]));
  const restantes = (sessao ?? []).filter(id => !visitadas.includes(id)).flatMap(id => { const a = porId.get(id); return a ? [a] : []; });
  const atual = restantes[0];
  const previa = useMemo(() => {
    if (!atual) return { toras: [], erro: '' };
    try { return { toras: simularArvoreEmPe(atual, percentual, empresa), erro: '' }; }
    catch (e) { return { toras: [], erro: e instanceof Error ? e.message : 'Não foi possível calcular a seção.' }; }
  }, [atual, percentual, empresa]);

  async function confirmar(todas: boolean) {
    if (trava.current || !pronto || !atual) return;
    if (todas && !window.confirm(`Simular todas as ${restantes.length} árvores restantes com meta de ${percentual}%? Serão criadas somente seções virtuais, sem alterar estoque físico ou saldos oficiais.`)) return;
    trava.current = true; setBusy(true);
    try {
      // Calculate the entire batch before persisting: invalid input never leaves a partial batch.
      const escolhidas = todas ? restantes : [atual];
      const toras = todas ? escolhidas.flatMap(a => simularArvoreEmPe(a, percentual, empresa)) : previa.toras;
      if (!toras.length || (!todas && previa.erro)) throw new Error(previa.erro || 'Nenhuma seção válida.');
      await salvar(toras);
      setVisitadas(ids => [...ids, ...escolhidas.map(a => a.id)]);
      toast.success(`${escolhidas.length} árvore(s) simulada(s) e guardada(s) para sincronização.`);
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Não foi possível guardar a simulação. Tente novamente.'); }
    finally { trava.current = false; setBusy(false); }
  }

  const medida = (n: number | null | undefined) => n == null ? 'Não informado' : Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 4 });
  return <section className="space-y-3 rounded-xl border-2 border-primary bg-card p-3" aria-label="Simular árvores em pé 1 a 1">
    <Button className="h-auto min-h-11 w-full whitespace-normal" disabled={!pronto || !pendentes.length || busy} onClick={() => { setSessao(pendentes.map(a => a.id)); setVisitadas([]); }}>Simular em pé (1 a 1) · {pronto ? `${pendentes.length} pendentes` : 'aguardando dados locais'}</Button>
    <p className="text-xs text-muted-foreground">Somente exploráveis em pé, sem toras físicas nem virtuais. Simulação pelo DAP; não registra abate.</p>
    {sessao && <div className="space-y-3" role="region" aria-label="Assistente de simulação">
      <div className="flex items-center justify-between gap-2"><h3 className="font-semibold">Simular árvores em pé 1 a 1</h3><Button variant="ghost" disabled={busy} onClick={() => setSessao(null)}>Fechar assistente</Button></div>
      {!pronto ? <p role="status">Aguardando os dados locais antes de confirmar.</p> : !atual ? <p role="status">Fila concluída. As árvores puladas continuam pendentes e podem ser retomadas ao abrir o assistente novamente.</p> : <>
        <p role="status">Árvore {sessao.indexOf(atual.id) + 1} de {sessao.length} pendentes · {restantes.length} restante(s) nesta sequência</p>
        <h4 className="text-lg font-bold">Árvore {atual.numero} · {atual.nome_vulgar}</h4>
        <dl className="grid grid-cols-2 gap-2 text-sm">
          <div><dt>Picada</dt><dd>{atual.picada ?? 'Não informada'}</dd></div>
          <div><dt>CAP (cm)</dt><dd>{medida(atual.cap)}</dd></div>
          <div><dt>DAP (cm)</dt><dd>{medida(atual.dap)}</dd></div>
          <div><dt>Altura (m)</dt><dd>{medida(atual.altura)}</dd></div>
          <div><dt>Volume do inventário (m³)</dt><dd>{medida(atual.volume)}</dd></div>
          <div><dt>Percentual alvo</dt><dd>{percentual}%</dd></div>
        </dl>
        <p className="text-xs text-muted-foreground">Estimativa automática: pé 1 = 95% do DAP (-5%), pé 2 até 1 cm menor; topo = 90% de cada diâmetro do pé. Comprimento limitado à altura do inventário e volume por Smalian. Ajuste a meta no campo de aproveitamento da aba.</p>
        {previa.erro && <p role="alert" className="text-sm text-destructive">{previa.erro} Você pode pular esta árvore.</p>}
        {previa.toras.map(t => <div key={t.id} className="rounded border border-amber-400 bg-amber-50 p-3 text-sm text-amber-950">
          <b>Seção {t.secao} · VIRTUAL</b>
          <p>DAP ficha: {medida(atual.dap)} cm → Pé simulado: {medida(t.dPe1)} / {medida(t.dPe2)} cm (redução: {medida((1 - t.dPe1 / Number(atual.dap)) * 100)}% / {medida((1 - t.dPe2 / Number(atual.dap)) * 100)}%) | Topo: {medida(t.dTopo1)} / {medida(t.dTopo2)} cm</p>
          <p>Pé 1 / 2: {medida(t.dPe1)} / {medida(t.dPe2)} cm · Topo 1 / 2: {medida(t.dTopo1)} / {medida(t.dTopo2)} cm</p>
          <p>Comprimento: {medida(t.comprimento)} m · Volume sugerido: {fmtM3(t.volumeProjetado)} m³</p>
          <p>Aproveitamento estimado: {medida(t.volumeProjetado / Number(atual.volume) * 100)}% · Meta: {percentual}%</p>
          {t.volumeProjetado + 0.0001 < Number(atual.volume) * percentual / 100 && <p>A altura disponível limita a estimativa; a meta não foi atingida.</p>}
        </div>)}
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy || !!previa.erro} onClick={() => void confirmar(false)}>{busy ? 'Guardando…' : 'Confirmar e próxima'}</Button>
          <Button variant="outline" disabled={busy} onClick={() => setVisitadas(ids => [...ids, atual.id])}>Pular</Button>
          <Button variant="outline" disabled={busy} onClick={() => void confirmar(true)}>Simular todas as {restantes.length} pendentes</Button>
        </div>
      </>}
    </div>}
  </section>;
}
