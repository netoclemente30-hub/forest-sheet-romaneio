import { GRUPOS_MAPA, contarGruposMapa, numerosDoFiltroArvores, type ArvoreClassificadaMapa, type FiltroMapa, type GrupoMapa } from '@/lib/mapa-campo';
import { Button } from './ui/button';

export function FiltrosArvoresMapa({ itens, filtro, busca, ocultas, onFiltro, onBusca }: {
  itens: ArvoreClassificadaMapa[]; filtro: FiltroMapa; busca: string; ocultas: number;
  onFiltro: (f: FiltroMapa) => void; onBusca: (s: string) => void;
}) {
  const contagens = contarGruposMapa(itens);
  const numeros = numerosDoFiltroArvores(busca);
  function removerNumero(remover: number) {
    onBusca(numeros.filter((n) => n !== remover).join(', '));
  }
  return <section className="shrink-0 space-y-2 rounded-lg border bg-card p-2" aria-label="Filtros das árvores no mapa">
    <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Categoria e exploração">
      {(['geral', ...Object.keys(GRUPOS_MAPA)] as FiltroMapa[]).map(f => <Button key={f} size="sm" variant={filtro === f ? 'default' : 'outline'} aria-pressed={filtro === f} className="min-h-11 shrink-0" onClick={() => onFiltro(f)}>
        {f !== 'geral' && <span aria-hidden="true" className="size-3 rounded-full border border-black" style={{ backgroundColor: GRUPOS_MAPA[f].cor }} />}
        {f === 'geral' ? 'Geral (Todas por cor)' : GRUPOS_MAPA[f].label} ({contagens[f]})
      </Button>)}
    </div>
    <div className="flex gap-2">
      <input type="search" aria-label="Buscar número da árvore ou plaqueta" placeholder="Números, intervalos (9, 12-15) ou espécie" value={busca} onChange={e => onBusca(e.target.value)} className="h-10 min-w-0 flex-1 rounded-md border bg-background px-3 text-sm" />
      {!!busca && <Button type="button" size="sm" variant="outline" onClick={() => onBusca('')}>Limpar filtro</Button>}
    </div>
    {numeros.length > 0 && <div className="flex flex-wrap gap-1" aria-label="Números filtrados">{numeros.map((n) => <button key={n} type="button" aria-label={`Remover ${n} do filtro`} onClick={() => removerNumero(n)} className="rounded-full border bg-muted px-2 py-1 text-xs">{n} ×</button>)}</div>}
    {ocultas > 0 && <p role="status" className="text-sm">{ocultas} árvore(s) encontrada(s) fora do filtro atual. <Button size="sm" variant="outline" onClick={() => onFiltro('geral')}>Exibir no Geral</Button></p>}
  </section>;
}

export function LegendaArvoresMapa() {
  return <details className="absolute bottom-10 left-2 z-10 max-w-[85%] rounded-md border border-black bg-white p-2 text-xs text-black shadow">
    <summary className="cursor-pointer font-semibold">Legenda das árvores</summary>
    <ul className="mt-2 space-y-1">{(Object.keys(GRUPOS_MAPA) as GrupoMapa[]).map(g => <li key={g} className="flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded-full border border-black" style={{ backgroundColor: GRUPOS_MAPA[g].cor }} />{GRUPOS_MAPA[g].label}</li>)}</ul>
  </details>;
}
