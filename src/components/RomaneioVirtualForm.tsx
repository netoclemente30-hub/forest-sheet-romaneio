import { CopiarDof } from "@/components/CopiarDof";
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { listarCadastrosRomaneio, listarPatiosSerraria } from '@/lib/cadastros-empresa';
import { montarRomaneioVirtual, exportarRomaneioVirtual, formatarVolumeVirtual, AVISO_ROMANEIO_VIRTUAL, type ArvoreRomaneioVirtual, type CabecalhoVirtual } from '@/lib/romaneio-virtual';
import type { ToraVirtual } from '@/lib/toras-virtuais';
import { salvarArquivo, type ArquivoGerado } from '@/lib/arquivo';
import { Button } from './ui/button';
import { Input } from './ui/input';

export function RomaneioVirtualForm({ empresa, autex, toras, arvores, aoConcluir, rotaPadrao = "" }: { empresa: string; autex: string; toras: ToraVirtual[]; arvores: ArvoreRomaneioVirtual[]; rotaPadrao?: string; aoConcluir: (toras: ToraVirtual[]) => Promise<void> }) {
  const [cab, setCab] = useState<CabecalhoVirtual>(() => {
    const d = new Date();
    let ultimaRota = rotaPadrao;
    try {
      if (empresa) {
        ultimaRota = localStorage.getItem(`rota-descricao:${empresa}:${autex}`) || localStorage.getItem(`rota-descricao:${empresa}`) || rotaPadrao;
      }
    } catch { /* Armazenamento indisponível: mantém os valores atuais. */ }
    return { placa: '', julieta: '', motorista: '', cpf: '', destino: '', data: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, descricao_rota: ultimaRota };
  });
  const [arquivo, setArquivo] = useState<{ dados: ArquivoGerado; origem: string } | null>(null);
  const [gerando, setGerando] = useState(false);
  const cad = useQuery({ queryKey: ['cadastros-romaneio', empresa], queryFn: () => listarCadastrosRomaneio(empresa), networkMode: 'always' });
  const patios = useQuery({ queryKey: ['patios-romaneio-virtual', empresa], queryFn: () => listarPatiosSerraria(empresa), networkMode: 'always' });
  const cabEfetivo = { ...cab, descricao_rota: cab.descricao_rota ?? rotaPadrao };
  let resumo: ReturnType<typeof montarRomaneioVirtual> | undefined;
  let erro = '';
  try { resumo = montarRomaneioVirtual(toras, arvores, empresa, autex, cabEfetivo); }
  catch (e) { erro = e instanceof Error ? e.message : 'Seleção inválida.'; }
  const origemDe = (r: NonNullable<typeof resumo>) => JSON.stringify({ ...r, itens: r.itens.map(({ concluidaEm: _em, concluidaPor: _por, ...t }) => t) });
  function alterar(k: keyof CabecalhoVirtual, valor: string) {
    setArquivo(null);
    setCab(c => ({ ...c, [k]: valor, ...(k === 'motorista' ? { cpf: cad.data?.motoristas.find(m => m.nome.toLowerCase() === valor.trim().toLowerCase())?.cpf ?? '' } : {}) }));
  }
  async function gerar(formato: 'pdf' | 'excel') {
    if (!resumo || gerando) return;
    const documento = resumo;
    setGerando(true); setArquivo(null);
    try {
      if (cabEfetivo.descricao_rota && empresa) {
        try {
          localStorage.setItem(`rota-descricao:${empresa}:${autex}`, cabEfetivo.descricao_rota);
          localStorage.setItem(`rota-descricao:${empresa}`, cabEfetivo.descricao_rota);
        } catch { /* Armazenamento indisponível: mantém os valores atuais. */ }
      }
      const dados = await exportarRomaneioVirtual(documento, formato);
      await aoConcluir(toras);
      setArquivo({ dados, origem: origemDe(documento) });
    }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Não foi possível gerar o arquivo.'); }
    finally { setGerando(false); }
  }
  return <div className="space-y-4">
    <p className="rounded border border-amber-500 bg-amber-50 p-3 text-xs font-semibold text-amber-950">{AVISO_ROMANEIO_VIRTUAL}</p>
    <div className="grid gap-3 sm:grid-cols-2">{([['placa', 'Placa do cavalo', 'text', 'virtual-veiculos'], ['julieta', 'Placa da julieta', 'text', 'virtual-veiculos'], ['motorista', 'Motorista', 'text', 'virtual-motoristas'], ['cpf', 'CPF', 'text', undefined], ['destino', 'Destino/Cliente', 'text', 'virtual-destinos'], ['data', 'Data', 'date', undefined]] as const).map(([k, label, type, list]) => <label key={k} className="text-sm">{label}<Input aria-label={label} maxLength={160} disabled={gerando} type={type} list={list} value={cab[k]} onChange={e => alterar(k, e.target.value)} /></label>)}</div>
    <datalist id="virtual-veiculos">{cad.data?.veiculos.map(v => <option key={v.placa} value={v.placa} />)}</datalist>
    <label className="block text-sm">Descrição da Rota<textarea aria-label="Descrição da Rota" className="mt-1 min-h-24 w-full rounded-md border bg-background p-3" maxLength={2000} disabled={gerando} value={cabEfetivo.descricao_rota} onChange={e => alterar('descricao_rota', e.target.value)} placeholder="Rodovias, ramais, pontos de referência e destino…" /></label>
    <datalist id="virtual-motoristas">{cad.data?.motoristas.map(m => <option key={m.nome} value={m.nome} />)}</datalist>
    <datalist id="virtual-destinos">{[...new Set([...(cad.data?.clientes.map(c => c.nome) ?? []), ...(patios.data?.map(p => p.nome) ?? [])])].map(n => <option key={n} value={n} />)}</datalist>
    <p className="text-xs text-muted-foreground">Escolha um cadastro disponível neste aparelho ou digite livremente. Estes dados são usados apenas no arquivo simulado.</p>
    {resumo && <CopiarDof cab={cabEfetivo} itens={resumo.itens.map(t => ({ autex: t.autex, arvore: t.arvore, picada: t.picada, secao: t.secao, especie: t.especie, nome_cientifico: t.nomeCientifico, volume: t.volumeProjetado }))} />}
    {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
    {resumo && <div className="overflow-auto"><table className="w-full text-sm"><caption className="text-left font-semibold">Resumo por espécie</caption><thead><tr><th className="text-left">Espécie</th><th>Toras</th><th className="text-right">Volume (m³)</th></tr></thead><tbody>{resumo.resumo.map(g => <tr key={g.especie}><td>{g.especie}</td><td className="text-center">{g.quantidade}</td><td className="text-right">{formatarVolumeVirtual(g.volume)}</td></tr>)}</tbody><tfoot><tr className="font-bold"><td>Total virtual</td><td className="text-center">{resumo.quantidade}</td><td className="text-right">{formatarVolumeVirtual(resumo.volume)}</td></tr></tfoot></table></div>}
    <div className="flex gap-2"><Button disabled={!resumo || gerando} onClick={() => void gerar('pdf')}>Gerar PDF</Button><Button variant="outline" disabled={!resumo || gerando} onClick={() => void gerar('excel')}>Gerar Excel</Button></div>
    {arquivo && resumo && arquivo.origem === origemDe(resumo) && <div className="rounded border p-3 space-y-2"><p className="break-all text-xs">{arquivo.dados.nome}</p><Button onClick={() => void salvarArquivo(arquivo.dados).catch(() => toast.error('Não foi possível salvar o arquivo.'))}>Salvar ou compartilhar arquivo</Button></div>}
  </div>;
}
