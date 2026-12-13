CREATE TABLE IF NOT EXISTS public.presencas_diarias (
  id uuid PRIMARY KEY,
  empresa_id uuid NOT NULL DEFAULT public.minha_empresa(),
  registrado_por uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id),
  funcionario text NOT NULL CHECK (length(trim(funcionario)) BETWEEN 2 AND 120),
  data date NOT NULL,
  turno text NOT NULL CHECK (turno IN ('08h', '14h')),
  status text NOT NULL CHECK (status IN ('presente', 'meio_dia', 'falta_dia_todo', 'falta_justificada')),
  justificativa text,
  criado_em timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, funcionario, data, turno)
);

ALTER TABLE public.presencas_diarias ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public.presencas_diarias TO authenticated;

CREATE POLICY presencas_diarias_ler ON public.presencas_diarias
  FOR SELECT TO authenticated
  USING (empresa_id = public.minha_empresa() AND public.pode_funcao(empresa_id, 'serraria_operar'));

CREATE POLICY presencas_diarias_registrar ON public.presencas_diarias
  FOR INSERT TO authenticated
  WITH CHECK (
    empresa_id = public.minha_empresa()
    AND registrado_por = auth.uid()
    AND public.pode_funcao(empresa_id, 'serraria_operar')
  );

CREATE POLICY presencas_diarias_corrigir ON public.presencas_diarias
  FOR UPDATE TO authenticated
  USING (empresa_id = public.minha_empresa() AND registrado_por = auth.uid() AND public.pode_funcao(empresa_id, 'serraria_operar'))
  WITH CHECK (empresa_id = public.minha_empresa() AND registrado_por = auth.uid() AND public.pode_funcao(empresa_id, 'serraria_operar'));
