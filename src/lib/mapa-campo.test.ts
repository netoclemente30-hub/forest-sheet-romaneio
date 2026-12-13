import { describe, expect, it } from "vitest";
import type { Arvore } from "./data";
import {
  ALTURA_MAPA, LARGURA_MAPA, acoesProximasMapa,
  centroMapa, janelaMapa, limitarZoom, numerosDoFiltroArvores,
  classificarArvoreMapa, classificarInventarioMapa, filtrarArvoresMapa, contarGruposMapa, GRUPOS_MAPA,
} from "./mapa-campo";
import { projetarDados } from './offline/projecao';
import type { ItemFila } from './offline/fila';
import type { Tora } from './data';

const empresa = "empresa-madenorte";
const agora = Date.parse("2026-11-16T14:00:00Z");
const arvore = {
  id: "394-b", empresa_id: empresa, numero: 394, autex: "autex geraldo",
  nome_vulgar: "Abiurana", picada: "12",
  latitude: -8.67868, longitude: -63.6456,
  abatida_em: null, nao_abatida_motivo: null,
} as unknown as Arvore;
const gps = {
  lat: -8.67868, lng: -63.6456, precisao: 5,
  capturado_em: new Date(agora).toISOString(),
};

describe('classificação e filtros offline do inventário no mapa', () => {
  it.each(['A explorar', 'Explorável', 'Comercial', '  EXPLORAVEL  ', 'A   explorar'])('mostra %s em pé somente sem exploração', categoria => {
    const a = { ...arvore, categoria };
    expect(classificarArvoreMapa(a)).toBe('exploraveis');
    expect(classificarArvoreMapa(a, true)).toBe('abatidas');
    expect(classificarArvoreMapa({ ...a, abatida_em: '2026-12-10' })).toBe('abatidas');
    expect(classificarArvoreMapa({ ...a, nao_abatida_motivo: 'OCA' })).toBe('outras');
    expect(classificarArvoreMapa(a, false, true)).toBe('outras');
    expect(classificarArvoreMapa({ ...a, encerrada: true })).toBe('outras');
  });
  it.each([
    ['Substituta', 'substitutas'], ['Porta semente', 'porta_semente'], ['PORTA-SEMENTE', 'porta_semente'],
    ['Remanescente', 'outras'], ['Outras', 'outras'], [null, 'outras'], ['desconhecida', 'outras'],
  ] as const)('classifica a categoria %s sem inventar exploração', (categoria, grupo) => {
    expect(classificarArvoreMapa({ ...arvore, categoria })).toBe(grupo);
    expect(classificarArvoreMapa({ ...arvore, categoria }, true)).toBe('abatidas');
  });
  it('prioriza evidência de exploração e reconhece status explícitos', () => {
    expect(classificarArvoreMapa({ ...arvore, status: 'Explorada' })).toBe('abatidas');
    expect(classificarArvoreMapa({ ...arvore, status: 'Abatida' })).toBe('abatidas');
    expect(classificarArvoreMapa({ ...arvore, explorada: true })).toBe('abatidas');
    expect(classificarArvoreMapa({ ...arvore, categoria: 'Substituta', nao_abatida_motivo: 'PRESERVADA' })).toBe('outras');
    expect(classificarArvoreMapa({ ...arvore, nao_abatida_motivo: 'OCA' }, true)).toBe('abatidas');
  });
  it('conta todas as categorias no Geral, inclusive árvores sem coordenadas, e mantém as cinco cores', () => {
    const categorias = ['A explorar', 'Comercial', 'Substituta', 'Porta semente', 'Remanescente'];
    const inventario = categorias.map((categoria, i) => ({ ...arvore, id: String(i), numero: i + 1, categoria, latitude: null, longitude: null }));
    const itens = classificarInventarioMapa(inventario, [{ empresa_id: empresa, autex: arvore.autex, arvore: 2, plaqueta: 900 }], empresa, arvore.autex);
    expect(contarGruposMapa(itens)).toEqual({ geral: 5, exploraveis: 1, abatidas: 1, substitutas: 1, porta_semente: 1, outras: 1 });
    const geral = filtrarArvoresMapa(itens, 'geral', '').visiveis;
    expect(geral.map(t => GRUPOS_MAPA[t.grupo].cor)).toEqual(['#16a34a', '#2563eb', '#eab308', '#dc2626', '#9333ea']);
    expect(filtrarArvoresMapa(itens, 'abatidas', '900').visiveis[0]?.arvore.numero).toBe(2);
    expect(filtrarArvoresMapa(itens, 'exploraveis', '900').ocultas).toHaveLength(1);
    expect(filtrarArvoresMapa(itens, 'geral', '900').visiveis).toHaveLength(1);
    expect(filtrarArvoresMapa(itens, 'geral', '2').visiveis).toHaveLength(1);
    expect(filtrarArvoresMapa(itens, 'geral', '999').visiveis).toHaveLength(0);
  });
  it('isola empresa e AUTEX mesmo com números repetidos nas toras', () => {
    const a = { ...arvore, categoria: 'Comercial' };
    const toras = [
      { empresa_id: 'outra', autex: a.autex, arvore: a.numero, plaqueta: 1 },
      { empresa_id: empresa, autex: 'outra', arvore: a.numero, plaqueta: 2 },
    ];
    const itens = classificarInventarioMapa([a, { ...a, empresa_id: 'outra' }, { ...a, autex: 'outra' }], toras, empresa, a.autex);
    expect(itens).toHaveLength(1); expect(itens[0]?.grupo).toBe('exploraveis');
    expect(filtrarArvoresMapa(itens, 'geral', '1').visiveis).toEqual([]);
    expect(classificarInventarioMapa([a], [], null, a.autex)).toEqual([]);
  });
  it('usa toras e status pendentes sem rede e ignora operações de simulação virtual', () => {
    const a = { ...arvore, categoria: 'A explorar' };
    const fila = [{ id: 'offline', criadoEm: 1, op: { tipo: 'tora_insert', dados: { empresa_id: empresa, autex: a.autex, arvore: a.numero, plaqueta: 800 } } }] as ItemFila[];
    const toras = projetarDados<Tora>('toras', [], fila, empresa);
    expect(classificarInventarioMapa([a], toras, empresa, a.autex)[0]?.grupo).toBe('abatidas');
    const status = [{ id: 'abate', criadoEm: 2, op: { tipo: 'arvore_gps', empresa_id: empresa, id: a.id, dados: { abatida_em: '2026-12-10' } } }] as ItemFila[];
    expect(classificarInventarioMapa(projetarDados('arvores', [a], status, empresa), [], empresa, a.autex)[0]?.grupo).toBe('abatidas');
    const virtual = [{ id: 'virtual', criadoEm: 3, op: { tipo: 'toras_virtuais', empresa_id: empresa, toras: [], remover: [] } }] as unknown as ItemFila[];
    expect(classificarInventarioMapa([a], projetarDados<Tora>('toras', [], virtual, empresa), empresa, a.autex)[0]?.grupo).toBe('exploraveis');
  });
  it('interpreta filtros múltiplos, intervalos e combinações sem duplicar identidades', () => {
    expect(numerosDoFiltroArvores('9, 6;8 10')).toEqual([6, 8, 9, 10]);
    expect(numerosDoFiltroArvores('10-12,9,12-15,20')).toEqual([9, 10, 11, 12, 13, 14, 15, 20]);
    expect(numerosDoFiltroArvores('15-10,0,1-999999')).toEqual([]);
    const itens = classificarInventarioMapa([
      { ...arvore, numero: 9 }, { ...arvore, id: '14', numero: 14 }, { ...arvore, id: '21', numero: 21 },
    ], [{ empresa_id: empresa, autex: arvore.autex, arvore: 14, plaqueta: 808 }, { empresa_id: empresa, autex: arvore.autex, arvore: 21, plaqueta: 815 }], empresa, arvore.autex);
    expect(filtrarArvoresMapa(itens, 'geral', '9, 12-15, 808').visiveis.map((i) => i.arvore.numero)).toEqual([9, 14]);
    expect(filtrarArvoresMapa(itens, 'geral', '20-22').visiveis.map((i) => i.arvore.numero)).toEqual([21]);
  });
});

describe("zoom do mapa GPS offline", () => {
  it("limita zoom de 1 a 12 vezes e descarta números inválidos", () => {
    expect(limitarZoom(0)).toBe(1);
    expect(limitarZoom(24)).toBe(12);
    expect(limitarZoom(Number.NaN)).toBe(1);
    expect(limitarZoom(4)).toBe(4);
  });
  it("mapa completo inicia em 640x420, sem deslocar coordenadas", () => {
    expect(janelaMapa(320, 210, 1)).toEqual([0, 0, LARGURA_MAPA, ALTURA_MAPA]);
  });
  it("zoom aproxima a região central e permite pan dentro das bordas", () => {
    expect(janelaMapa(320, 210, 2)).toEqual([160, 105, 320, 210]);
    expect(centroMapa(-100, 99999, 2)).toEqual({ x: 160, y: 315 });
    expect(janelaMapa(-100, 99999, 2)).toEqual([0, 210, 320, 210]);
  });
});

describe("ações que aparecem ao se aproximar da árvore", () => {
  it("cortador vê somente abater quando está com GPS válido até 100 m", () => {
    const resultado = acoesProximasMapa([arvore], gps, true, false, [], empresa, agora);
    expect(resultado).toHaveLength(1);
    expect(resultado[0]?.acao).toBe("abater");
    expect(resultado[0]?.arvore.numero).toBe(394);
  });
  it("tratorista vê arrasto mesmo antes de o abate estar sincronizado", () => {
    const resultado = acoesProximasMapa([arvore], gps, false, true, [], empresa, agora);
    expect(resultado.map((r) => r.acao)).toEqual(["arrastar"]);
  });
  it("árvore abatida não oferece novo abate, mas permite arrasto", () => {
    const abatida = { ...arvore, abatida_em: "2026-11-16T13:00:00Z" };
    const resultado = acoesProximasMapa([abatida], gps, true, true, [], empresa, agora);
    expect(resultado.map((r) => r.acao)).toEqual(["arrastar"]);
  });
  it("não oferece arrasto novamente quando já está registrado", () => {
    expect(acoesProximasMapa([arvore], gps, false, true, [{
      empresa_id: empresa, autex: arvore.autex, arvore: arvore.numero,
    }], empresa, agora)).toEqual([]);
  });
  it("não mostra ações em outra empresa mesmo com a mesma árvore", () => {
    expect(acoesProximasMapa([arvore], gps, true, true, [], "rj", agora)).toEqual([]);
    expect(acoesProximasMapa([arvore], gps, true, true, [], null, agora)).toEqual([]);
  });
  it("bloqueia ações com GPS impreciso, antigo ou a mais de 100 m", () => {
    const impreciso = { ...gps, precisao: 120 };
    const antigo = { ...gps, capturado_em: new Date(agora - 180000).toISOString() };
    const longe = { ...gps, lat: gps.lat + 0.003 };
    for (const leitura of [impreciso, antigo, longe]) {
      expect(acoesProximasMapa([arvore], leitura, true, true, [], empresa, agora)).toEqual([]);
    }
  });
  it("árvore sem coordenadas ou marcada como não abatida não permite operações", () => {
    const semGPS = { ...arvore, latitude: null, longitude: null };
    const naoAbatida = { ...arvore, nao_abatida_motivo: "OCA" };
    expect(acoesProximasMapa([semGPS], gps, true, true, [], empresa, agora)).toEqual([]);
    expect(acoesProximasMapa([naoAbatida], gps, true, true, [], empresa, agora)).toEqual([]);
  });
  it("sem cargo autorizado, aproximação não registra nem habilita ação", () => {
    expect(acoesProximasMapa([arvore], gps, false, false, [], empresa, agora)).toEqual([]);
  });
});
