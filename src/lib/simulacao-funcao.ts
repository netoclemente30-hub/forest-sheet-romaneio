import { funcaoValida, type Papel } from './funcoes';

export type PapelSimulado = Exclude<Papel, 'sem_funcao'>;
export const EVENTO_SIMULACAO = 'gestor-simulacao-funcao';
export function podeSimular(email: string | undefined, superadmin: boolean): boolean {
  return superadmin && email?.trim().toLowerCase() === 'netoclemente30@gmail.com';
}
export function papelSimuladoValido(valor: unknown): valor is PapelSimulado {
  return valor === 'superadmin' || valor === 'admin_empresa' || funcaoValida(valor);
}
export function lerSimulacao(usuario: string): PapelSimulado {
  try {
    const valor = sessionStorage.getItem(`simular-funcao:${usuario}`);
    return papelSimuladoValido(valor) ? valor : 'superadmin';
  } catch { return 'superadmin'; }
}
export function salvarSimulacao(usuario: string, papel: PapelSimulado) {
  if (!papelSimuladoValido(papel)) return;
  sessionStorage.setItem(`simular-funcao:${usuario}`, papel);
  window.dispatchEvent(new Event(EVENTO_SIMULACAO));
}
