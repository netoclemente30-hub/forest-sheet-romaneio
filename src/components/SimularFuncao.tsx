import { useAuth } from '@/hooks/useAuth';
import { FUNCOES } from '@/lib/funcoes';
import { papelSimuladoValido } from '@/lib/simulacao-funcao';
import { getEmpresaAtiva } from '@/lib/empresa';
import { toast } from 'sonner';

export function SimularFuncao() {
  const { podeSimularFuncao, simulando, funcaoSimulada, simularFuncao } = useAuth();
  if (!podeSimularFuncao) return null;
  return <label className="flex flex-wrap items-center gap-2 text-xs">
    Simular função
    <select aria-label="Simular função" value={funcaoSimulada}
      className={`h-9 max-w-56 rounded-md border bg-forest px-2 text-sm text-forest-foreground ${simulando ? 'border-amber-400 ring-1 ring-amber-400/40' : 'border-primary-foreground/30'}`}
      onChange={(event) => {
        const valor = event.target.value;
        if (!papelSimuladoValido(valor)) return;
        if (valor !== 'superadmin' && !getEmpresaAtiva()) {
          toast.error('Selecione uma empresa antes de simular uma função.'); return;
        }
        try { simularFuncao(valor); } catch { toast.error('Não foi possível salvar a simulação nesta sessão.'); }
      }}>
      <option value="superadmin">Admin Geral (Padrão)</option>
      <option value="admin_empresa">Admin da empresa</option>
      {FUNCOES.map(({ valor, nome }) => <option key={valor} value={valor}>{nome}</option>)}
    </select>
    {simulando && <span role="status" className="text-amber-200">Simulação da interface · ações gravam dados reais</span>}
  </label>;
}
