-- Pendente: aplicar apenas depois de 20261214000100_gerente_campo_presencas.sql.
-- O histórico sem identidade continua nulo; não relacionar funcionários por nome.
BEGIN;
ALTER TABLE public.presencas_diarias ADD COLUMN IF NOT EXISTS colaborador_id uuid;
CREATE INDEX IF NOT EXISTS presencas_diarias_empresa_colaborador_data_idx
  ON public.presencas_diarias (empresa_id, colaborador_id, data);
COMMIT;
