-- PROPOSTA PARA REVISÃO. NÃO APLICADA. Não incluída no journal de migrations.
-- Pré-requisito: public.pode_registrar_presenca(uuid), empresa_usuarios,
-- funcoes_funcionarios e has_role já existentes. A política da tabela deve
-- chamar essa função em INSERT e UPDATE. Esta proposta não implementa
-- auditoria, idempotência ou controle de concorrência.
BEGIN;
CREATE OR REPLACE FUNCTION public.pode_registrar_presenca(_empresa uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT auth.uid() IS NOT NULL AND _empresa IS NOT NULL AND (
    public.has_role(auth.uid(), 'superadmin') OR (
      EXISTS (
        SELECT 1 FROM public.empresa_usuarios eu
        WHERE eu.user_id = auth.uid() AND eu.empresa_id = _empresa
      ) AND EXISTS (
        SELECT 1 FROM public.funcoes_funcionarios f
        WHERE f.user_id = auth.uid() AND f.empresa_id = _empresa
          AND f.funcao IN ('gerente_escritorio', 'gerente_patio')
      )
    )
  );
$$;
REVOKE ALL ON FUNCTION public.pode_registrar_presenca(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.pode_registrar_presenca(uuid) TO authenticated;
COMMIT;
