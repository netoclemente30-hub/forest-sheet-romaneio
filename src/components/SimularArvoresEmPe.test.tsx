import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SimularArvoresEmPe } from './SimularArvoresEmPe';
import type { Arvore } from '@/lib/data';
import type { ToraVirtual } from '@/lib/toras-virtuais';

const erroToast = vi.hoisted(() => vi.fn());
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: erroToast } }));
const arvore = (numero: number): Arvore => ({ id: String(numero), numero, empresa_id: 'empresa', autex: 'A', categoria: 'A explorar', nome_vulgar: 'Ipê', nome_cientifico: null, dap: 50, cap: 157, altura: 20, volume: 2, picada: '12', abatida_em: null, nao_abatida_motivo: null } as Arvore);
afterEach(() => { cleanup(); vi.restoreAllMocks(); erroToast.mockClear(); });
function abrir(salvar = vi.fn().mockResolvedValue(undefined), pendentes = [arvore(1), arvore(2), arvore(3)]) {
  const props = { pendentes, empresa: 'empresa', percentual: 70, pronto: true, salvar };
  const view = render(<SimularArvoresEmPe {...props} />);
  fireEvent.click(screen.getByRole('button', { name: /Simular em pé/ }));
  return { ...view, props, salvar };
}
it('confirma a prévia e avança somente após gravação durável, sem fechar', async () => {
  let resolver!: () => void;
  const salvar = vi.fn((_toras: ToraVirtual[]) => new Promise<void>(r => { resolver = r; }));
  abrir(salvar);
  expect(screen.getByText('CAP (cm)')).toBeInTheDocument();
  expect(screen.getByText(/DAP ficha: 50 cm/)).toHaveTextContent('Pé simulado: 47,5 / 46,5 cm (redução: 5% / 7%)');
  expect(screen.getByText(/Árvore 1 de 3/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar e próxima' }));
  expect(screen.getByRole('button', { name: 'Pular' })).toBeDisabled();
  expect(screen.getByText(/Árvore 1 de 3/)).toBeInTheDocument();
  resolver();
  await waitFor(() => expect(screen.getByText(/Árvore 2 de 3/)).toBeInTheDocument());
  expect(salvar).toHaveBeenCalledTimes(1);
  expect(salvar.mock.calls[0]?.[0]).toMatchObject([{ arvore: 1, tipo: 'virtual', dPe1: 47.5 }]);
  expect(screen.getByRole('region', { name: 'Assistente de simulação' })).toBeInTheDocument();
});
it('pula sem gravar e pede confirmação para simular somente as restantes', async () => {
  const { salvar } = abrir();
  fireEvent.click(screen.getByRole('button', { name: 'Pular' }));
  expect(salvar).not.toHaveBeenCalled();
  const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false);
  fireEvent.click(screen.getByRole('button', { name: 'Simular todas as 2 pendentes' }));
  expect(salvar).not.toHaveBeenCalled();
  confirmar.mockReturnValue(true);
  fireEvent.click(screen.getByRole('button', { name: 'Simular todas as 2 pendentes' }));
  await screen.findByText(/Fila concluída/);
  expect(salvar.mock.calls[0]?.[0].map((t: { arvore: number }) => t.arvore)).toEqual([2, 3]);
});
it('mantém a árvore e a prévia para tentar novamente após falha de armazenamento', async () => {
  const salvar = vi.fn().mockRejectedValue(new Error('Armazenamento cheio'));
  abrir(salvar);
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar e próxima' }));
  await waitFor(() => expect(erroToast).toHaveBeenCalledWith('Armazenamento cheio'));
  expect(screen.getByText(/Árvore 1 de 3/)).toBeInTheDocument();
  salvar.mockResolvedValue(undefined);
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar e próxima' }));
  await screen.findByText(/Árvore 2 de 3/);
  expect(salvar.mock.calls[0]?.[0]).toEqual(salvar.mock.calls[1]?.[0]);
});
it('não grava lote parcial com DAP ausente e permite pular a árvore inválida', async () => {
  const { salvar } = abrir(undefined, [arvore(1), { ...arvore(2), dap: null }]);
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  fireEvent.click(screen.getByRole('button', { name: 'Simular todas as 2 pendentes' }));
  await waitFor(() => expect(erroToast).toHaveBeenCalled());
  expect(salvar).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Pular' }));
  expect(screen.getByRole('alert')).toHaveTextContent('DAP');
  expect(screen.getByRole('button', { name: 'Confirmar e próxima' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Pular' })).toBeEnabled();
});
it('remove da sequência árvores que ganharam lançamento enquanto o painel estava aberto', () => {
  const { rerender, props } = abrir();
  rerender(<SimularArvoresEmPe {...props} pendentes={[arvore(2), arvore(3)]} />);
  expect(screen.getByText(/Árvore 2 de 3/)).toBeInTheDocument();
});
