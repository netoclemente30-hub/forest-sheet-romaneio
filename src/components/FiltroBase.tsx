import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

type Props = { titulo: string; valores: string[]; selecionados: string[]; onChange: (valores: string[]) => void };
export function FiltroBase({ titulo, valores, selecionados, onChange }: Props) {
  const [busca, setBusca] = useState("");
  const opcoes = useMemo(() => {
    const contagem = new Map<string, number>();
    for (const valor of valores) contagem.set(valor, (contagem.get(valor) ?? 0) + 1);
    return [...contagem].sort(([a], [b]) => a.localeCompare(b, "pt-BR"));
  }, [valores]);
  const termo = busca.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const alternar = (valor: string) => onChange(!selecionados.length ? opcoes.map(([v]) => v).filter(v => v !== valor) : selecionados.includes(valor) ? selecionados.filter(v => v !== valor) : [...selecionados, valor]);
  return <Popover><PopoverTrigger asChild><Button variant="outline" size="sm">{titulo} {selecionados.length ? `(${selecionados.length})` : "(Todas)"}</Button></PopoverTrigger>
    <PopoverContent align="start" className="w-72 max-w-[90vw] space-y-2">
      <Input placeholder={`Buscar ${titulo.toLowerCase()}`} value={busca} onChange={e => setBusca(e.target.value)} />
      <div className="flex gap-2"><Button type="button" size="sm" variant="outline" onClick={() => onChange([])}>Selecionar tudo</Button><Button type="button" size="sm" variant="ghost" onClick={() => onChange([])}>Limpar</Button></div>
      <p className="text-xs text-muted-foreground">{selecionados.length || opcoes.length} selecionado(s)</p>
      <div className="max-h-64 overflow-y-auto space-y-2">{opcoes.filter(([v]) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().includes(termo)).map(([valor, qtd]) => <label key={valor} className="flex cursor-pointer items-center gap-2 text-sm"><input type="checkbox" checked={!selecionados.length || selecionados.includes(valor)} onChange={() => alternar(valor)} /><span>{valor} ({qtd})</span></label>)}</div>
    </PopoverContent></Popover>;
}
