import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { expect, it, vi } from 'vitest';
import { RomaneioVirtualForm } from './RomaneioVirtualForm';
import type { ToraVirtual } from '@/lib/toras-virtuais';

vi.mock('@/lib/cadastros-empresa', () => ({ listarCadastrosRomaneio: async () => ({ motoristas: [{ nome: 'João', cpf: '123' }], veiculos: [], clientes: [] }), listarPatiosSerraria: async () => [] }));
vi.mock('@/lib/romaneio-virtual', async importOriginal => ({ ...await importOriginal<typeof import('@/lib/romaneio-virtual')>(), exportarRomaneioVirtual: async () => ({ nome: 'simulado.pdf', blob: new Blob() }) }));
vi.mock('@/lib/arquivo', () => ({ salvarArquivo: vi.fn() }));
const t: ToraVirtual = { id: '1', criadaEm: '', empresaId: 'empresa', autex: 'A', arvore: 1, secao: 'A', especie: 'Ipê', nomeCientifico: null, percentualProjetado: 70, volumeProjetado: 1.2345, dTopo1: 40, dTopo2: 39, dPe1: 45, dPe2: 44, comprimento: 5 };

it('preenche CPF do cadastro e invalida o arquivo após mudar cabeçalho ou seleção', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const aoConcluir = vi.fn(async () => {});
  const view = (toras: ToraVirtual[]) => <QueryClientProvider client={client}><RomaneioVirtualForm empresa="empresa" autex="A" toras={toras} arvores={[]} aoConcluir={aoConcluir} /></QueryClientProvider>;
  const { rerender } = render(view([t]));
  await waitFor(() => expect(document.querySelector('option[value="João"]')).not.toBeNull());
  fireEvent.change(screen.getByLabelText('Motorista'), { target: { value: 'João' } });
  expect(screen.getByLabelText('CPF')).toHaveValue('123');
  fireEvent.change(screen.getByLabelText('Descrição da Rota'), { target: { value: 'BR-230\nRamal 15' } });
  expect(screen.getByLabelText('Descrição da Rota')).toHaveValue('BR-230\nRamal 15');
  fireEvent.click(screen.getByRole('button', { name: 'Gerar PDF' }));
  await screen.findByRole('button', { name: 'Salvar ou compartilhar arquivo' });
  expect(aoConcluir).toHaveBeenCalledWith([t]);
  rerender(view([{ ...t, concluidaEm: '2026-12-11T00:00:00Z', concluidaPor: 'usuario' }]));
  expect(screen.getByRole('button', { name: 'Salvar ou compartilhar arquivo' })).toBeVisible();
  fireEvent.change(screen.getByLabelText('Destino/Cliente'), { target: { value: 'Outro pátio' } });
  expect(screen.queryByRole('button', { name: 'Salvar ou compartilhar arquivo' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Gerar PDF' }));
  await screen.findByRole('button', { name: 'Salvar ou compartilhar arquivo' });
  rerender(view([]));
  expect(screen.queryByRole('button', { name: 'Salvar ou compartilhar arquivo' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Gerar PDF' })).toBeDisabled();
});

it('não libera o arquivo quando a conclusão não fica guardada no aparelho', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const aoConcluir = vi.fn(async () => { throw new Error('Fila indisponível'); });
  render(<QueryClientProvider client={client}><RomaneioVirtualForm empresa="empresa" autex="A" toras={[t]} arvores={[]} aoConcluir={aoConcluir} /></QueryClientProvider>);
  fireEvent.click(screen.getByRole('button', { name: 'Gerar PDF' }));
  await waitFor(() => expect(aoConcluir).toHaveBeenCalledWith([t]));
  expect(screen.queryByRole('button', { name: 'Salvar ou compartilhar arquivo' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Gerar PDF' })).toBeEnabled();
});
