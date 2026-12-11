import { toast } from 'sonner';
import { Button } from './ui/button';
import { pacoteDof, type ItemDof } from '@/lib/dof-plus';
export function CopiarDof({ cab, itens }: { cab: Parameters<typeof pacoteDof>[0]; itens: ItemDof[] }) {
  return <Button variant="outline" disabled={!itens.length} onClick={() => { try { const texto = JSON.stringify(pacoteDof(cab, itens), null, 2); void navigator.clipboard.writeText(texto).then(() => toast.success('Pacote DOF+ copiado! Abra a tela de Oferta ou Emissão do DOF+ e clique na extensão.')).catch(() => toast.error('Não foi possível copiar. Verifique a permissão da área de transferência.')); } catch (e) { toast.error(e instanceof Error ? e.message : 'Não foi possível copiar.'); } }}>Copiar pacote para Extensão DOF+</Button>;
}
