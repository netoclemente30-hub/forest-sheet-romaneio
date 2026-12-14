-- Não altera registros históricos; a criação falha e é revertida se já houver duplicatas.
-- Fechamentos sem identidade continuam preservados e exigem revisão manual.
CREATE UNIQUE INDEX IF NOT EXISTS financeiro_fechamento_empresa_colaborador_competencia_uidx
  ON public.financeiro_lancamentos (
    empresa_id,
    (detalhes->>'colaborador_id'),
    (date_trunc('month', data::timestamp without time zone))
  )
  WHERE subaba = 'funcionarios'
    AND detalhes->>'tipo_registro' = 'folha'
    AND NULLIF(detalhes->>'colaborador_id', '') IS NOT NULL;
