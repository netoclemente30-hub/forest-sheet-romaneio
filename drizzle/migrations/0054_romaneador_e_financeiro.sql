-- Financeiro: tabela independente com RLS por empresa e perfil.
-- O controle de ações de Manejo permanece na migration Supabase dedicada,
-- que preserva a lista atual de permissões e não concede usuarios_gerenciar.
CREATE TABLE IF NOT EXISTS public.transacoes_financeiras (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id),
  tipo text NOT NULL CHECK (tipo IN ('receita', 'despesa')),
  categoria text NOT NULL,
  descricao text NOT NULL,
  valor numeric NOT NULL CHECK (valor >= 0),
  data date NOT NULL DEFAULT current_date,
  criado_em timestamptz NOT NULL DEFAULT now(),
  criado_por uuid DEFAULT auth.uid()
);

CREATE INDEX IF NOT EXISTS transacoes_financeiras_empresa_idx
  ON public.transacoes_financeiras(empresa_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.transacoes_financeiras TO authenticated;
GRANT ALL ON public.transacoes_financeiras TO service_role;
ALTER TABLE public.transacoes_financeiras ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "financeiro_acesso_total" ON public.transacoes_financeiras;
CREATE POLICY "financeiro_acesso_total" ON public.transacoes_financeiras FOR ALL TO authenticated
USING (
  public.has_role(auth.uid(), 'superadmin')
  OR (
    EXISTS (
      SELECT 1 FROM public.empresa_usuarios eu
      WHERE eu.empresa_id = transacoes_financeiras.empresa_id AND eu.user_id = auth.uid()
    )
    AND (
      public.has_role(auth.uid(), 'admin')
      OR public.minha_funcao() = 'gerente_escritorio'
    )
  )
)
WITH CHECK (
  public.has_role(auth.uid(), 'superadmin')
  OR (
    EXISTS (
      SELECT 1 FROM public.empresa_usuarios eu
      WHERE eu.empresa_id = transacoes_financeiras.empresa_id AND eu.user_id = auth.uid()
    )
    AND (
      public.has_role(auth.uid(), 'admin')
      OR public.minha_funcao() = 'gerente_escritorio'
    )
  )
);
