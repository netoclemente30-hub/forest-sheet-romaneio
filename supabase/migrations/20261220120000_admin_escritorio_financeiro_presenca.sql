-- Gerente de escritório e administradores da empresa podem registrar e corrigir presença.
DROP POLICY IF EXISTS presencas_diarias_ler ON public.presencas_diarias;
DROP POLICY IF EXISTS presencas_diarias_registrar ON public.presencas_diarias;
DROP POLICY IF EXISTS presencas_diarias_corrigir ON public.presencas_diarias;

CREATE POLICY presencas_diarias_ler ON public.presencas_diarias
  FOR SELECT TO authenticated
  USING (
    empresa_id = public.minha_empresa()
    AND (public.pode_funcao(empresa_id, 'serraria_operar') OR public.pode_funcao(empresa_id, 'registros_ver'))
  );

CREATE POLICY presencas_diarias_registrar ON public.presencas_diarias
  FOR INSERT TO authenticated
  WITH CHECK (
    empresa_id = public.minha_empresa()
    AND registrado_por = auth.uid()
    AND (public.pode_funcao(empresa_id, 'serraria_operar') OR public.pode_funcao(empresa_id, 'registros_ver'))
  );

CREATE POLICY presencas_diarias_corrigir ON public.presencas_diarias
  FOR UPDATE TO authenticated
  USING (
    empresa_id = public.minha_empresa()
    AND (public.pode_funcao(empresa_id, 'serraria_operar') OR public.pode_funcao(empresa_id, 'registros_ver'))
  )
  WITH CHECK (
    empresa_id = public.minha_empresa()
    AND (public.pode_funcao(empresa_id, 'serraria_operar') OR public.pode_funcao(empresa_id, 'registros_ver'))
  );
