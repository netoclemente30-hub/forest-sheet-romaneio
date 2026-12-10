import { describe, expect, it } from 'vitest';
import { montarRomaneioVirtual, exportarRomaneioVirtual, AVISO_ROMANEIO_VIRTUAL } from './romaneio-virtual';
import type { ToraVirtual } from './toras-virtuais';
import * as XLSX from 'xlsx';

const cab = { placa: 'ABC1D23', julieta: 'DEF4G56', motorista: 'Motorista exemplo', cpf: '', destino: 'Pátio exemplo', data: '2026-12-10', descricao_rota: 'BR-230, km 15\nRamal do pátio' };
const tora = (arvore: number, especie = 'Ipê', volumeProjetado = 1.2345): ToraVirtual => ({ id: `virtual-${arvore}`, criadaEm: '2026-12-10T12:00:00Z', empresaId: 'empresa', autex: 'A', arvore, secao: 'A', especie, nomeCientifico: null, percentualProjetado: 70, volumeProjetado, dTopo1: 40, dTopo2: 39, dPe1: 45, dPe2: 44, comprimento: 5 });
const montar = (toras: ToraVirtual[]) => montarRomaneioVirtual(toras, [], 'empresa', 'A', cab);
const ler = (blob: Blob) => new Promise<ArrayBuffer>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result as ArrayBuffer); r.onerror = () => reject(r.error); r.readAsArrayBuffer(blob); });

describe('romaneio virtual', () => {
  it('agrupa por espécie e soma as linhas com precisão de quatro casas', () => {
    const toras = [tora(3, 'Ipê', 0.2), tora(2, 'Cedro', 1.23456), tora(1, 'Ipê', 0.1)];
    const antes = JSON.stringify(toras);
    const r = montar(toras);
    expect(r.resumo).toEqual([{ especie: 'Cedro', quantidade: 1, volume: 1.2346 }, { especie: 'Ipê', quantidade: 2, volume: 0.3 }]);
    expect(r.volume).toBe(1.5346); expect(r.quantidade).toBe(3);
    expect(r.itens.map(t => t.arvore)).toEqual([1, 2, 3]);
    expect(r.tipo).toBe('romaneio_virtual'); expect(r.aviso).toBe(AVISO_ROMANEIO_VIRTUAL);
    expect(r.itens.every(t => t.tipo === 'virtual')).toBe(true);
    expect(JSON.stringify(toras)).toBe(antes);
    expect(r).not.toHaveProperty('romaneio_id');
  });
  it('busca picada e nome científico somente na árvore da mesma empresa e AUTEX', () => {
    const arvores = [{ empresa_id: 'outra', autex: 'A', numero: 1, picada: 'errada' }, { empresa_id: 'empresa', autex: 'B', numero: 1, picada: 'errada' }, { empresa_id: 'empresa', autex: 'A', numero: 1, picada: 'P07', nome_cientifico: 'Handroanthus sp.' }];
    const r = montarRomaneioVirtual([tora(1), tora(2)], arvores, 'empresa', 'A', cab);
    expect(r.itens[0]).toMatchObject({ picada: 'P07', nomeCientifico: 'Handroanthus sp.' });
    expect(r.itens[1]!.picada).toBeNull();
    expect(r.cab).toEqual(cab); expect(r.cab).not.toBe(cab);
  });
  it('recusa seleção vazia, duplicada, fora do escopo, datas e volumes inválidos', () => {
    expect(() => montar([])).toThrow();
    expect(() => montar([tora(1), { ...tora(1), id: 'outro' }])).toThrow(/duplicadas/);
    expect(() => montar([{ ...tora(1), empresaId: 'outra' }])).toThrow(/empresa/);
    expect(() => montar([{ ...tora(1), autex: 'B' }])).toThrow(/AUTEX/);
    expect(() => montar([tora(1, 'Ipê', NaN)])).toThrow(/medidas/);
    expect(() => montarRomaneioVirtual([tora(1)], [], 'empresa', 'A', { ...cab, data: '2026-02-31' })).toThrow(/data/);
  });
  it('gera Excel com aviso, linhas individuais, resumo e volumes numéricos formatados', async () => {
    const arquivo = await exportarRomaneioVirtual(montar([tora(1), tora(2)]), 'excel');
    const wb = XLSX.read(await ler(arquivo.blob), { type: 'array', cellNF: true });
    const ws = wb.Sheets[wb.SheetNames[0]!]!;
    expect(arquivo.nome).toBe('romaneio_simulado_A_2026-12-10.xlsx');
    expect(ws['A1'].v).toBe(AVISO_ROMANEIO_VIRTUAL);
    expect(ws['A6'].v).toBe('Descrição da Rota: ' + cab.descricao_rota);
    expect(ws['K9']).toMatchObject({ v: 1.2345, t: 'n', z: '0.0000' });
    expect(ws['A12'].v).toBe('Resumo por espécie');
    expect(ws['C14']).toMatchObject({ v: 2.469, z: '0.0000' });
  });
  it('gera PDF sem persistir registros oficiais', async () => {
    const arquivo = await exportarRomaneioVirtual(montar([tora(1)]), 'pdf');
    expect(arquivo.nome).toBe('romaneio_simulado_A_2026-12-10.pdf');
    expect(arquivo.blob.type).toBe('application/pdf');
    expect(new TextDecoder().decode((await ler(arquivo.blob)).slice(0, 5))).toBe('%PDF-');
  });
});
