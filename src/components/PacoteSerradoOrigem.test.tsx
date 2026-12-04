import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import { PacoteSerradoForm } from './PacoteSerradoForm';
import type { PacoteSerrado } from '@/lib/madeira-serrada';

const mocks = vi.hoisted(() => ({ salvar: vi.fn().mockResolvedValue(undefined) }));
const tora = (plaqueta: number, serrada_em: string | null, extra: Record<string, unknown> = {}) => ({ publico_id: `t${plaqueta}`, empresa_id: 'empresa', plaqueta, arvore: plaqueta * 10, secao: null, autex: 'A1', especie: 'Cupiúba', serrada_em, volume: 2, ...extra });
vi.mock('@/lib/madeira-serrada', async importOriginal => ({ ...await importOriginal<typeof import('@/lib/madeira-serrada')>(), salvarPacote: mocks.salvar, autexSerradasQuery: () => ({ queryKey: ['test-autex'], queryFn: async () => [] }) }));
vi.mock('@/lib/data', async importOriginal => ({ ...await importOriginal<typeof import('@/lib/data')>(), torasQuery: { queryKey: ['test-toras'], queryFn: async () => [
  tora(3, '2026-03-01T10:00:00Z'), tora(1, '2026-01-01T10:00:00Z'), tora(2, '2026-02-01T10:00:00Z', { especie: 'Jatobá' }),
  tora(4, null), tora(5, '2025-01-01T10:00:00Z', { empresa_id: 'outra' }),
] } }));
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
afterEach(() => { cleanup(); mocks.salvar.mockClear(); });

it('lista toras serradas da empresa das mais antigas, sugere por espécie sem vincular sozinho e salva o vínculo confirmado', async () => {
  const outro = { id: 'p-outro', empresa_id: 'empresa', toras_origem: ['t3'], itens: [] } as unknown as PacoteSerrado;
  render(<QueryClientProvider client={new QueryClient()}><PacoteSerradoForm empresa="empresa" pacotes={[outro]} onSalvo={() => {}} onCancelar={() => {}} /></QueryClientProvider>);
  fireEvent.change(screen.getByLabelText('Número do pacote'), { target: { value: '30' } });
  fireEvent.change(screen.getByLabelText('Espécie padrão'), { target: { value: 'Cupiúba' } });
  fireEvent.change(screen.getByLabelText('Peças 1.0m bitola 1'), { target: { value: '1' } });
  fireEvent.click(screen.getByText(/Origem e desdobro/));
  const itens = await screen.findAllByRole('checkbox');
  const textos = itens.map(c => c.closest('label')?.textContent ?? '');
  expect(textos.map(t => t.match(/Plaqueta (\d+)/)?.[1])).toEqual(['1', '2', '3']);
  expect(textos[0]).toContain('sugerida');
  expect(textos[2]).toContain('já citada em 1 pacote(s)');
  expect(itens.every(c => c.getAttribute('aria-checked') === 'false')).toBe(true);
  expect(screen.getByText(/0 tora\(s\) vinculada\(s\)/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar e vincular as 1 sugeridas' }));
  fireEvent.click(within(screen.getByText(/Plaqueta 3 ·/).closest('label') as HTMLElement).getByRole('checkbox'));
  expect(screen.getByText(/2 tora\(s\) vinculada\(s\) · 4,0000 m³ em tora \(referência, não soma ao volume do pacote\)/)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Filtrar toras por espécie'), { target: { value: 'Jatobá' } });
  expect(screen.getAllByRole('checkbox')).toHaveLength(3);
  await act(async () => { fireEvent.submit(screen.getByRole('button', { name: 'Salvar pacote' }).closest('form') as HTMLFormElement); });
  await vi.waitFor(() => expect(mocks.salvar).toHaveBeenCalled());
  expect(mocks.salvar.mock.calls[0]?.[2]).toEqual(expect.objectContaining({ toras_origem: ['t1', 't3'] }));
  expect(mocks.salvar.mock.calls[0]?.[3]).toHaveLength(1);
});
