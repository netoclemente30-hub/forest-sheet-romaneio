import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { FiltrosArvoresMapa } from './FiltrosArvoresMapa';
import type { Arvore } from '@/lib/data';
afterEach(cleanup);
it('mostra contagens e permite revelar busca oculta sem apagar o número buscado', () => {
  const onFiltro = vi.fn(); const onBusca = vi.fn();
  render(<FiltrosArvoresMapa itens={[{ arvore: { id: '1' } as Arvore, grupo: 'substitutas', plaquetas: [] }]} filtro="exploraveis" busca="123" ocultas={1} onFiltro={onFiltro} onBusca={onBusca} />);
  expect(screen.getByRole('button', { name: /Substitutas \(1\)/ })).toHaveAttribute('aria-pressed', 'false');
  expect(screen.getByRole('button', { name: /Exploráveis.*\(0\)/ })).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(screen.getByRole('button', { name: 'Exibir no Geral' }));
  expect(onFiltro).toHaveBeenCalledWith('geral'); expect(onBusca).not.toHaveBeenCalled();
  expect(screen.getByRole('searchbox')).toHaveValue('123');
});
