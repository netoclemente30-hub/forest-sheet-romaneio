import { supabase } from '@/integrations/supabase/client';
import { fila, type Fila, type ItemFila } from './offline/fila';
import { idb } from './offline/db';
import { comCache, guardarCopiaOffline, lerCache } from './offline/cache';
import { capturarLog } from './registro';
import { getEmpresaAtiva, lerEmpresaSalva } from './empresa';
import { sessaoDoAparelho } from './offline/sessao';
import type { ToraVirtual } from './toras-virtuais';

export const chaveVirtual = (t: ToraVirtual) => JSON.stringify([t.empresaId, t.autex, t.arvore, t.secao]);

export function validarVirtuais(toras: ToraVirtual[], empresa: string, autex?: string): ToraVirtual[] {
  if (!Array.isArray(toras)) throw new Error('Cópia de simulações inválida.');
  const unicas = new Map<string, ToraVirtual>();
  for (const t of toras) {
    if (!t || t.empresaId !== empresa || (autex !== undefined && t.autex !== autex)) throw new Error('A cópia pertence a outra empresa ou AUTEX.');
    if ((t.lancadaEm != null && !Number.isFinite(Date.parse(t.lancadaEm))) || (t.lancadaPor != null && typeof t.lancadaPor !== 'string')) throw new Error('Status de lançamento Sinaflor inválido.');
    if ((t.concluidaEm != null && !Number.isFinite(Date.parse(t.concluidaEm))) || (t.concluidaPor != null && typeof t.concluidaPor !== 'string')) throw new Error('Status de conclusão do romaneio inválido.');
    if (!t.autex?.trim() || !Number.isInteger(t.arvore) || t.arvore <= 0 || !/^[A-Z0-9_-]{1,12}$/.test(t.secao)
      || ![t.dTopo1, t.dTopo2, t.dPe1, t.dPe2, t.comprimento, t.volumeProjetado].every(v => Number.isFinite(v) && v > 0)
      || !Number.isFinite(t.percentualProjetado) || t.percentualProjetado < 1 || t.percentualProjetado > 150
      || typeof t.especie !== 'string' || !Number.isFinite(Date.parse(t.criadaEm))) throw new Error('Há uma seção virtual inválida. A cópia original foi preservada.');
    const registro = { ...t, id: /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(t.id) ? t.id : crypto.randomUUID() };
    const anterior = unicas.get(chaveVirtual(t));
    if (anterior && JSON.stringify({ ...anterior, id: '' }) !== JSON.stringify({ ...registro, id: '' })) throw new Error('Há seções duplicadas com dados diferentes na cópia.');
    unicas.set(chaveVirtual(t), registro);
  }
  return [...unicas.values()];
}

export function projetarVirtuais(base: ToraVirtual[], itens: ItemFila[], empresa: string): ToraVirtual[] {
  const mapa = new Map(base.filter(t => t.empresaId === empresa).map(t => [chaveVirtual(t), t]));
  for (const { op, estado, erro } of itens) {
    if (estado === 'enviado' || op.tipo !== 'toras_virtuais' || op.empresa_id !== empresa) continue;
    if (op.conclusao) {
      for (const t of op.toras) {
        const atual = mapa.get(chaveVirtual(t));
        if (!atual || t.empresaId !== empresa || atual.concluidaEm) continue;
        mapa.set(chaveVirtual(t), { ...atual, concluidaEm: op.conclusao.em, concluidaPor: op.conclusao.por });
      }
      continue;
    }
    if (op.lancamento) {
      for (const t of op.toras) {
        const atual = mapa.get(chaveVirtual(t));
        if (!atual || t.empresaId !== empresa) continue;
        if (op.lancamento.reverter) {
          if (!erro && (atual.lancadaEm ?? null) === (t.lancadaEm ?? null)) mapa.set(chaveVirtual(t), { ...atual, lancadaEm: null, lancadaPor: null });
        } else if (!atual.lancadaEm) mapa.set(chaveVirtual(t), { ...atual, lancadaEm: op.lancamento.em, lancadaPor: op.lancamento.por });
      }
      continue;
    }
    for (const t of op.toras) if (t.empresaId === empresa && !mapa.has(chaveVirtual(t))) mapa.set(chaveVirtual(t), t);
    for (const t of op.remover) if (t.empresaId === empresa) mapa.delete(chaveVirtual(t));
  }
  return [...mapa.values()];
}

async function confirmarContexto(empresa: string, usuario?: string) {
  const s = await sessaoDoAparelho();
  if (!s || (usuario && s.user.id !== usuario) || (getEmpresaAtiva() ?? lerEmpresaSalva(s.user.id)) !== empresa) throw new Error('A conta ou empresa mudou. Abra a ficha novamente.');
  return s.user.id;
}

export async function enfileirarVirtuais(empresa: string, toras: ToraVirtual[], remover: ToraVirtual[] = [], f: Fila = fila()) {
  const usuario = await confirmarContexto(empresa);
  const validadas = validarVirtuais(toras, empresa);
  const excluidas = validarVirtuais(remover, empresa);
  const log = await capturarLog('Simulações virtuais', `${validadas.length} inclusão(ões), ${excluidas.length} exclusão(ões) · sem alteração de estoque`);
  await confirmarContexto(empresa, usuario);
  await f.enfileirar({ tipo: 'toras_virtuais', empresa_id: empresa, toras: validadas, remover: excluidas, log });
}

/** Marca localmente o lote do romaneio e preserva a intenção para sincronizar depois. */
export async function concluirRomaneioVirtuais(empresaId: string, ids: readonly string[]): Promise<number> {
  const usuario = await confirmarContexto(empresaId);
  const unicos = new Set(ids);
  if (!unicos.size) throw new Error('Selecione ao menos uma seção virtual.');
  const base = await lerCache<ToraVirtual>('toras-virtuais-compartilhadas', empresaId) ?? [];
  const atuais = projetarVirtuais(base, await fila().listar(), empresaId);
  const toras = atuais.filter(t => unicos.has(t.id));
  if (toras.length !== unicos.size) throw new Error('Uma seção não está disponível nesta empresa. Atualize a lista antes de concluir.');
  const selecionadas = toras.filter(t => !t.concluidaEm);
  if (!selecionadas.length) return 0;
  const log = await capturarLog('Concluir sugestões com romaneio simulado', `${selecionadas.length} seções virtuais · sem Sinaflor, romaneio oficial ou alteração de estoque`);
  await confirmarContexto(empresaId, usuario);
  await fila().enfileirar({ tipo: 'toras_virtuais', empresa_id: empresaId, toras: selecionadas, remover: [],
    conclusao: { em: log.criado_em, por: usuario }, log });
  return selecionadas.length;
}

/** Captures the exact batch and original status before durable offline enqueue. */
export async function confirmarLancamentoVirtuais(empresaId: string, ids: readonly string[], reverter = false): Promise<void> {
  const usuario = await confirmarContexto(empresaId);
  const unicos = new Set(ids);
  if (!unicos.size) throw new Error('Selecione ao menos uma seção virtual.');
  const base = await lerCache<ToraVirtual>('toras-virtuais-compartilhadas', empresaId) ?? [];
  const atuais = projetarVirtuais(base, await fila().listar(), empresaId);
  const toras = atuais.filter(t => unicos.has(t.id));
  if (toras.length !== unicos.size) throw new Error('Uma seção não está disponível nesta empresa. Atualize a lista antes de confirmar.');
  const selecionadas = toras.filter(t => reverter ? !!t.lancadaEm : !t.lancadaEm);
  if (!selecionadas.length) return;
  const log = await capturarLog(reverter ? 'Desfazer confirmação Sinaflor' : 'Confirmar lançamento Sinaflor', `${selecionadas.length} seções virtuais · confirmação manual, sem alteração de estoque`);
  await confirmarContexto(empresaId, usuario);
  await fila().enfileirar({ tipo: 'toras_virtuais', empresa_id: empresaId, toras: selecionadas, remover: [],
    lancamento: { em: log.criado_em, por: usuario, reverter }, log });
}

// The marker is written AFTER durable queue intent. A crash between them can
// enqueue twice, but the natural-key upsert never duplicates a section.
export async function migrarFonteVirtual(chave: string, dados: ToraVirtual[], empresa: string, deps = {
  ler: (k: string) => idb.get<boolean>('cache', k),
  marcar: (k: string) => idb.put('cache', true, k),
  enviar: (t: ToraVirtual[]) => enfileirarVirtuais(empresa, t),
}) {
  const marcador = `toras-virtuais:migrado:v2:${empresa}:${chave}`;
  if (await deps.ler(marcador)) return;
  const toras = validarVirtuais(dados, empresa);
  if (toras.length) await deps.enviar(toras);
  await deps.marcar(marcador);
}

export async function migrarVirtuaisLocais(empresa: string) {
  const usuario = await confirmarContexto(empresa);
  const executar = async () => {
    const prefixo = `toras-virtuais:v1:${empresa}:`;
    const fontes: Array<[string, unknown]> = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)!;
      if (k.startsWith(prefixo)) fontes.push([`localStorage:${k}`, JSON.parse(localStorage.getItem(k) ?? '[]')]);
    }
    // Also accept company-keyed copies in the app's IndexedDB cache; never
    // scan or claim unscoped data from another account/database.
    for (const k of await idb.keys('cache')) {
      if (typeof k === 'string' && (k.startsWith(prefixo) || k.startsWith(`${usuario}:${empresa}:${prefixo}`))) {
        const valor = await idb.get<{ dados?: unknown } | unknown[]>('cache', k);
        fontes.push([`indexedDB:${k}`, Array.isArray(valor) ? valor : valor?.dados]);
      }
    }
    for (const [k, dados] of fontes) {
      await confirmarContexto(empresa, usuario);
      await migrarFonteVirtual(k, dados as ToraVirtual[], empresa);
    }
  };
  if (navigator.locks) await navigator.locks.request(`migrar-virtuais:${empresa}`, executar);
  else await executar();
}

export async function buscarVirtuais(empresa: string): Promise<ToraVirtual[]> {
  return comCache('toras-virtuais-compartilhadas', () => carregarVirtuaisNuvem(empresa), empresa);
}

export async function confirmarCacheVirtuais(empresa: string) {
  const usuario = await confirmarContexto(empresa);
  const toras = await carregarVirtuaisNuvem(empresa);
  await confirmarContexto(empresa, usuario);
  // Do not remove queue intent until the confirmed shared state is durable.
  // If this fails, replay is safe because the server kept an atomic receipt.
  await guardarCopiaOffline('toras-virtuais-compartilhadas', toras, empresa, usuario);
}

async function carregarVirtuaisNuvem(empresa: string): Promise<ToraVirtual[]> {
    const todas: ToraVirtual[] = [];
    for (let inicio = 0; ; inicio += 500) {
      // Local cast: the generated Supabase schema is managed separately.
      const { data, error } = await supabase.from('toras_virtuais' as never).select('dados').eq('company_id', empresa).order('id').range(inicio, inicio + 499);
      if (error) throw error;
      const lote = (data ?? []) as unknown as { dados: ToraVirtual }[];
      todas.push(...validarVirtuais(lote.map(r => r.dados), empresa));
      if (lote.length < 500) return todas;
    }
}
