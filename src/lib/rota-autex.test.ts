import { expect, it } from 'vitest';
import { rotaDaCarga } from './rota-autex';
it('isola a rota por empresa e AUTEX, sem escolher uma rota para cargas mistas', () => {
  const rotas = [{ empresa_id: 'a', numero: '1', rota_padrao: 'Ramal A' }, { empresa_id: 'b', numero: '1', rota_padrao: 'Ramal B' }, { empresa_id: 'a', numero: '2', rota_padrao: 'BR-230' }];
  expect(rotaDaCarga(rotas, 'a', [{ autex: '1' }])).toBe('Ramal A');
  expect(rotaDaCarga(rotas, 'b', [{ autex: '1' }])).toBe('Ramal B');
  expect(rotaDaCarga(rotas, 'a', [{ autex: '1' }, { autex: '2' }])).toBe('');
  expect(rotaDaCarga(rotas, 'a', [])).toBe('');
  expect(rotaDaCarga(rotas, 'a', [{ autex: '3' }])).toBe('');
});
