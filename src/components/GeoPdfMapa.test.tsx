import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { GeoPdfMapa } from './GeoPdfMapa';
import type { Arvore } from '@/lib/data';

vi.mock('@tanstack/react-query', () => ({ useQuery: () => ({ data: [{ id: 'pdf', atualizado_em: '1' }] }) }));
vi.mock('@/lib/mapa-pdf', () => ({ mapaPdfQuery: () => ({}), baixarMapaPdf: async () => ({ blob: { arrayBuffer: async () => new ArrayBuffer(0) } }) }));
vi.mock('@/lib/geopdf', () => ({
  renderizarGeoPdf: async () => ({ largura: 500, altura: 500, imagem: 'data:image/png;base64,', geo: { pagina: 1 } }),
  conversorMapa: async () => ({ tela: () => [100, 100], gps: () => ({ lat: 0, lng: 0 }) }),
}));
afterEach(cleanup);

it('aplica as mesmas cores do GPS e remove marcadores ocultos sem recarregar o PDF', async () => {
  const a = { id: '1', numero: 1, latitude: -8, longitude: -63, categoria: 'Comercial' } as Arvore;
  const b = { ...a, id: '2', numero: 2, categoria: 'Substituta' };
  const grupos = new Map([['1', 'abatidas'], ['2', 'substitutas']] as const);
  const props = { autex: 'A', atual: null, rastros: [], encerrado: false, onArvore: vi.fn(), grupos };
  const { rerender } = render(<GeoPdfMapa {...props} arvores={[a, b]} />);
  fireEvent.click(screen.getByRole('button', { name: /Ler GeoPDF/ }));
  const abatida = await screen.findByRole('button', { name: /Árvore 1 no GeoPDF/ });
  expect(abatida.querySelector('circle')).toHaveAttribute('fill', '#2563eb');
  expect(screen.getByRole('button', { name: /Árvore 2 no GeoPDF/ }).querySelector('circle')).toHaveAttribute('fill', '#eab308');
  fireEvent.click(abatida); expect(props.onArvore).toHaveBeenCalledWith(a);
  rerender(<GeoPdfMapa {...props} arvores={[b]} />);
  expect(screen.queryByRole('button', { name: /Árvore 1 no GeoPDF/ })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Árvore 2 no GeoPDF/ })).toBeInTheDocument();
});
