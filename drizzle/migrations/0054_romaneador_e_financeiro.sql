-- Módulo Financeiro: tabela e políticas RLS restritas a admin_empresa, gerente_escritorio e superadmin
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
CREATE INDEX IF NOT EXISTS transacoes_financeiras_empresa_idx ON public.transacoes_financeiras(empresa_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.transacoes_financeiras TO authenticated;
GRANT ALL ON public.transacoes_financeiras TO service_role;
ALTER TABLE public.transacoes_financeiras ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "financeiro_acesso_total" ON public.transacoes_financeiras;
CREATE POLICY "financeiro_acesso_total" ON public.transacoes_financeiras FOR ALL TO authenticated
USING (
  public.has_role(auth.uid(), 'superadmin')
  OR (
    EXISTS (SELECT 1 FROM public.empresa_usuarios eu WHERE eu.empresa_id = transacoes_financeiras.empresa_id AND eu.user_id = auth.uid())
    AND (
      public.has_role(auth.uid(), 'admin')
      OR public.minha_funcao() = 'gerente_escritorio'
    )
  )
)
WITH CHECK (
  public.has_role(auth.uid(), 'superadmin')
  OR (
    EXISTS (SELECT 1 FROM public.empresa_usuarios eu WHERE eu.empresa_id = transacoes_financeiras.empresa_id AND eu.user_id = auth.uid())
    AND (
      public.has_role(auth.uid(), 'admin')
      OR public.minha_funcao() = 'gerente_escritorio'
    )
  )
);

-- Atualização da função pode_funcao para o perfil 'romaneador' ter acesso total irrestrito ao Manejo Florestal
CREATE OR REPLACE FUNCTION public.pode_funcao(_empresa uuid, _acao text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE f text;
BEGIN
  IF auth.uid() IS NULL OR _empresa IS NULL THEN RETURN false; END IF;
  IF public.has_role(auth.uid(),'superadmin') THEN RETURN true; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.empresa_usuarios eu WHERE eu.user_id = auth.uid() AND eu.empresa_id = _empresa) THEN RETURN false; END IF;
  IF public.has_role(auth.uid(),'admin') THEN RETURN true; END IF;
  SELECT ff.funcao INTO f FROM public.funcoes_funcionarios ff WHERE ff.user_id = auth.uid() AND ff.empresa_id = _empresa;
  IF f IS NULL THEN RETURN false; END IF;
  IF f = 'romaneador' THEN
    IF _acao IN ('mapa_ver','mapa_abater','mapa_arrastar','mapa_rastrear','toras_ver','toras_lancar','patios_criar','carga_criar','nfe_txt','carga_consultar','serraria_ver','relatorios','registros_ver','base_importar','informacoes_ver','usuarios_gerenciar') THEN
      RETURN true;
    END IF;
  END IF;
  RETURN CASE _acao
    WHEN 'mapa_ver' THEN f IN ('cortador','tratorista','romaneador','gerente_escritorio')
    WHEN 'mapa_abater' THEN f IN ('cortador','romaneador')
    WHEN 'mapa_arrastar' THEN f IN ('tratorista','romaneador')
    WHEN 'mapa_rastrear' THEN f IN ('cortador','tratorista','romaneador')
    WHEN 'toras_ver' THEN f IN ('romaneador','tratorista','motorista','gerente_patio','gerente_escritorio')
    WHEN 'toras_lancar' THEN f IN ('romaneador','admin_empresa')
    WHEN 'patios_criar' THEN f IN ('romaneador')
    WHEN 'carga_criar' THEN f IN ('motorista','romaneador')
    WHEN 'nfe_txt' THEN f IN ('motorista','romaneador')
    WHEN 'carga_consultar' THEN f IN ('motorista','gerente_patio','gerente_escritorio','romaneador')
    WHEN 'serraria_ver' THEN f IN ('gerente_patio','gerente_escritorio','romaneador')
    WHEN 'relatorios_serraria' THEN f IN ('gerente_patio','gerente_escritorio','romaneador')
    WHEN 'serraria_operar' THEN f IN ('gerente_patio')
    WHEN 'relatorios' THEN f IN ('gerente_patio','gerente_escritorio','romaneador')
    WHEN 'registros_ver' THEN f IN ('gerente_escritorio','romaneador')
    WHEN 'informacoes_ver' THEN f IN ('gerente_escritorio','romaneador')
    ELSE false
  END;
END $$;
