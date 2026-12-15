import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { idb } from './offline/db';
import { criarFila, pertenceAoContexto, type ItemFila, type Op } from './offline/fila';
import { sincronizar, executarOp } from './offline/sync';
import { informarConexao } from './offline/conexao';
import { migrarFonteVirtual, migrarVirtuaisLocais, projetarVirtuais, validarVirtuais } from './toras-virtuais-sync';
import { lerCopiaVirtuais } from './toras-virtuais-restaurar';
import { confirmarLancamentoVirtuais, concluirRomaneioVirtuais } from './toras-virtuais-sync';
import { exportarTorasVirtuais, type ToraVirtual } from './toras-virtuais';

const rpc = vi.hoisted(() => vi.fn(async () => ({ error: null })));
const consulta = vi.hoisted(() => {
  const q = { select: vi.fn(), eq: vi.fn(), order: vi.fn(), range: vi.fn(async () => ({ data: [] as { dados: unknown }[], error: null })) };
  q.select.mockReturnValue(q); q.eq.mockReturnValue(q); q.order.mockReturnValue(q);
  return q;
});
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc, from: () => consulta } }));
vi.mock('./offline/sessao', () => ({ sessaoDoAparelho: async () => ({ user: { id: 'usuario', email: 'u@teste.test' } }) }));
vi.mock('./empresa', () => ({ getEmpresaAtiva: () => 'empresa', lerEmpresaSalva: () => 'empresa' }));
vi.mock('./registro', () => ({ capturarLog: async () => ({ acao: 'Virtual', detalhe: 'Simulação', user_email: 'u@teste.test', lat: null, lng: null, criado_em: '2026-12-08T12:00:00Z' }) }));

const tora = (arvore = 1): ToraVirtual => ({ id: crypto.randomUUID(), criadaEm: '2026-12-08T12:00:00Z', empresaId: 'empresa', autex: 'A', arvore, secao: 'B', especie: 'Ipê', nomeCientifico: null, percentualProjetado: 70, volumeProjetado: 1, dTopo1: 40, dTopo2: 39, dPe1: 45, dPe2: 44, comprimento: 5 });
const log = { acao: 'Virtual', detalhe: 'Simulação', user_email: 'u@teste.test', lat: null, lng: null, criado_em: '2026-12-08T12:00:00Z' };
const op = (toras: ToraVirtual[], remover: ToraVirtual[] = []): Op => ({ tipo: 'toras_virtuais', empresa_id: 'empresa', toras, remover, log });
const item = (operacao: Op): ItemFila => ({ id: crypto.randomUUID(), criadoEm: Date.now(), usuario_id: 'usuario', op: operacao });
beforeEach(async () => {
  rpc.mockClear(); localStorage.clear(); informarConexao(true);
  for (const k of await idb.keys('cache')) await idb.del('cache', k);
  for (const k of await idb.keys('fila')) await idb.del('fila', k);
});

describe('compartilhamento virtual offline', () => {
  it('conclui o lote do romaneio imediatamente, sem repetir nem confirmar Sinaflor', async () => {
    const a = tora(), b = tora(2);
    await idb.put('cache', { dados: [a, b] }, 'usuario:empresa:toras-virtuais-compartilhadas');
    await expect(concluirRomaneioVirtuais('empresa', [a.id, a.id])).resolves.toBe(1);
    let itens = await idb.getAll<ItemFila>('fila');
    expect(itens).toHaveLength(1);
    expect(projetarVirtuais([a, b], itens, 'empresa')).toEqual([
      { ...a, concluidaEm: log.criado_em, concluidaPor: 'usuario' }, b,
    ]);
    expect(projetarVirtuais([a, b], itens, 'empresa')[0]!.lancadaEm).toBeUndefined();
    await expect(concluirRomaneioVirtuais('empresa', [a.id])).resolves.toBe(0);
    expect(await idb.getAll('fila')).toHaveLength(1);
    await expect(concluirRomaneioVirtuais('outra', [a.id])).rejects.toThrow(/empresa/);
    itens = await idb.getAll<ItemFila>('fila');
    expect(projetarVirtuais([a, b], itens, 'outra')).toEqual([]);
  });

  it('confirma e desfaz offline somente o lote exato, sem alterar medidas', async () => {
    let instante = Date.now();
    const relogio = vi.spyOn(Date, 'now').mockImplementation(() => ++instante);
    const a = tora(), b = tora(2);
    await idb.put('cache', { dados: [a, b] }, 'usuario:empresa:toras-virtuais-compartilhadas');
    await confirmarLancamentoVirtuais('empresa', [a.id, a.id]);
    let itens = await idb.getAll<ItemFila>('fila');
    expect(itens).toHaveLength(1);
    const confirmado = projetarVirtuais([a, b], itens, 'empresa');
    expect(confirmado[0]).toEqual({ ...a, lancadaEm: log.criado_em, lancadaPor: 'usuario' });
    expect(confirmado[1]).toEqual(b);
    await confirmarLancamentoVirtuais('empresa', [a.id]);
    expect(await idb.getAll('fila')).toHaveLength(1);
    await confirmarLancamentoVirtuais('empresa', [a.id], true);
    relogio.mockRestore();
    itens = (await idb.getAll<ItemFila>('fila')).sort((x, y) => x.criadoEm - y.criadoEm);
    expect(projetarVirtuais([a, b], itens, 'empresa')[0]).toMatchObject({ lancadaEm: null, lancadaPor: null });
    expect(a.lancadaEm).toBeUndefined();
    await expect(confirmarLancamentoVirtuais('outra', [a.id])).rejects.toThrow(/empresa/);
    await expect(confirmarLancamentoVirtuais('empresa', ['inexistente'])).rejects.toThrow(/disponível/);
  });
  it('não ressuscita excluídas nem libera exportação após reversão em conflito', () => {
    const t = { ...tora(), lancadaEm: log.criado_em, lancadaPor: 'usuario' };
    const reversao: Op = { tipo: 'toras_virtuais', empresa_id: 'empresa', toras: [t], remover: [], log, lancamento: { em: log.criado_em, por: 'usuario', reverter: true } };
    expect(projetarVirtuais([], [item(reversao)], 'empresa')).toEqual([]);
    expect(projetarVirtuais([t], [{ ...item(reversao), erro: 'conflito' }], 'empresa')).toEqual([t]);
    const recente = { ...t, lancadaEm: '2026-12-11T12:00:00Z' };
    expect(projetarVirtuais([recente], [item(reversao)], 'empresa')).toEqual([recente]);
  });
  it('envia a conclusão pelo RPC com recibo, snapshots e sem autor arbitrário', async () => {
    const t = tora();
    const operacao: Op = { tipo: 'toras_virtuais', empresa_id: 'empresa', toras: [t], remover: [], log,
      conclusao: { em: log.criado_em, por: 'usuario' } };
    await executarOp(operacao, 'operacao');
    expect(rpc).toHaveBeenCalledWith('sincronizar_toras_virtuais', expect.objectContaining({
      _company: 'empresa', _operacao: 'operacao', _toras: [t], _remover: [],
      _log: { ...log, conclusao_romaneio: { em: log.criado_em } },
    }));
  });

  it('envia confirmação pelo RPC existente com metadados e snapshots', async () => {
    const t = tora();
    const operacao: Op = { tipo: 'toras_virtuais', empresa_id: 'empresa', toras: [t], remover: [], log, lancamento: { em: log.criado_em, por: 'usuario', reverter: false } };
    await executarOp(operacao, 'operacao');
    expect(rpc).toHaveBeenCalledWith('sincronizar_toras_virtuais', expect.objectContaining({ _toras: [t], _remover: [], _log: { ...log, confirmacao_sinaflor: { em: log.criado_em, reverter: false } } }));
  });
  it('migra 155 seções locais uma vez e preserva a cópia original', async () => {
    const toras = Array.from({ length: 155 }, (_, i) => tora(i + 1));
    const chave = 'toras-virtuais:v1:empresa:A';
    localStorage.setItem(chave, JSON.stringify(toras));
    localStorage.setItem('toras-virtuais:v1:outra:A', JSON.stringify([{ ...tora(), empresaId: 'outra' }]));
    await migrarVirtuaisLocais('empresa'); await migrarVirtuaisLocais('empresa');
    const fila = await idb.getAll<ItemFila>('fila');
    expect(fila).toHaveLength(1);
    expect(fila[0]!.op).toMatchObject({ tipo: 'toras_virtuais', empresa_id: 'empresa', toras });
    expect(JSON.parse(localStorage.getItem(chave)!)).toEqual(toras);
  });
  it('recupera cópia no IndexedDB e não marca migração antes de persistir a fila', async () => {
    await idb.put('cache', { dados: [tora()] }, 'toras-virtuais:v1:empresa:A');
    await migrarVirtuaisLocais('empresa');
    expect(await idb.getAll('fila')).toHaveLength(1);
    const marcar = vi.fn();
    await expect(migrarFonteVirtual('falha', [tora()], 'empresa', { ler: async () => false, marcar, enviar: async () => { throw new Error('QuotaExceededError'); } })).rejects.toThrow('Quota');
    expect(marcar).not.toHaveBeenCalled();
  });
  it('projeta compartilhadas e pendentes sem duplicar e sem alterar o estoque', () => {
    const t = tora(); const outra = { ...tora(2), empresaId: 'outra' };
    const base = [t, outra];
    expect(projetarVirtuais(base, [item(op([{ ...t, id: crypto.randomUUID() }]))], 'empresa')).toEqual([t]);
    expect(projetarVirtuais(base, [item(op([], [t]))], 'empresa')).toEqual([]);
    expect(base).toEqual([t, outra]);
    expect(pertenceAoContexto(item(op([t])), { id: 'usuario', email: null }, 'outra')).toBe(false);
  });
  it('retém intento após resposta perdida, repete o mesmo UUID e confirma depois', async () => {
    const f = criarFila({ all: () => idb.getAll('fila'), put: i => idb.put('fila', i), del: id => idb.del('fila', id) });
    const i = await f.enfileirar(op([tora()]));
    const enviar = vi.fn().mockRejectedValueOnce(new Error('Failed to fetch')).mockResolvedValue(undefined);
    await sincronizar(f, enviar); informarConexao(true);
    expect((await f.listar())[0]!.envio_iniciado).toBe(true);
    await sincronizar(f, enviar);
    expect(enviar.mock.calls.map(c => c[1])).toEqual([i.id, i.id]);
    expect(await f.listar()).toEqual([]);
  });
  it('envia só à RPC virtual com empresa e operação estáveis', async () => {
    const t = tora(); consulta.range.mockResolvedValueOnce({ data: [{ dados: t }], error: null });
    await executarOp(op([t]), 'operacao');
    expect(rpc).toHaveBeenCalledExactlyOnceWith('sincronizar_toras_virtuais', { _company: 'empresa', _operacao: 'operacao', _toras: [t], _remover: [], _log: log });
    expect(consulta.eq).toHaveBeenCalledWith('company_id', 'empresa');
    expect(await idb.get('cache', 'usuario:empresa:toras-virtuais-compartilhadas')).toMatchObject({ dados: [t] });
  });
  it('rejeita empresa diferente, medidas inválidas e duplicatas conflitantes', () => {
    const t = tora();
    expect(() => validarVirtuais([t], 'outra')).toThrow(/empresa/);
    expect(() => validarVirtuais([{ ...t, dPe2: NaN }], 'empresa')).toThrow(/inválida/);
    expect(() => validarVirtuais([t, { ...t, volumeProjetado: 2 }], 'empresa')).toThrow(/duplicadas/);
  });
  it('restaura JSON completo sem perder UUID, diâmetros e metadados', async () => {
    const t = tora();
    const bytes = new TextEncoder().encode(JSON.stringify({ formato: 'gestor-florestal-toras-virtuais', versao: 1, empresaId: 'empresa', autex: 'A', toras: [t] })).buffer;
    expect(await lerCopiaVirtuais(bytes, 'backup.json', 'empresa', 'A')).toEqual([t]);
    await expect(lerCopiaVirtuais(bytes, 'backup.json', 'outra', 'A')).rejects.toThrow(/incompatível/);
  });
  it('restaura o Excel já exportado e valida a AUTEX antes de enfileirar', async () => {
    const t = tora(); const arquivo = await exportarTorasVirtuais([t], 'excel');
    const bytes = await new Promise<ArrayBuffer>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result as ArrayBuffer); r.onerror = reject; r.readAsArrayBuffer(arquivo.blob); });
    expect(await lerCopiaVirtuais(bytes, arquivo.nome, 'empresa', 'A')).toMatchObject([{ ...t, id: expect.any(String), criadaEm: expect.any(String) }]);
    await expect(lerCopiaVirtuais(bytes, arquivo.nome, 'empresa', 'B')).rejects.toThrow(/AUTEX/);
  });
});
