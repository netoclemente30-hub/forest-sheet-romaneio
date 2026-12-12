BEGIN;
-- Extend only the Manejo action set, retaining the installed membership checks
-- and permissions of all other roles. Never grant usuarios_gerenciar.
DO $migration$
DECLARE definicao text;
BEGIN
  SELECT pg_get_functiondef('public.pode_funcao(uuid,text)'::regprocedure) INTO definicao;
  IF position('RETURN CASE _acao' IN definicao) = 0 THEN
    RAISE EXCEPTION 'Definição de pode_funcao mudou: revisar antes de aplicar';
  END IF;
  definicao := replace(definicao, 'RETURN CASE _acao', $patch$
    IF f = 'romaneador' AND _acao = ANY(ARRAY[
      'manejo_administrar','mapa_ver','mapa_abater','mapa_arrastar','mapa_rastrear',
      'toras_ver','toras_lancar','patios_criar','carga_criar','carga_consultar',
      'nfe_txt','base_importar','relatorios'
    ]) THEN RETURN true; END IF;
    RETURN CASE _acao
  $patch$);
  EXECUTE definicao;
END $migration$;

-- Extra policies are scoped by the existing company-and-role authorization.
-- Do not widen grants on toras: measured edits continue through the audited RPC.
DO $migration$
DECLARE tabela text;
BEGIN
  FOREACH tabela IN ARRAY ARRAY['arvores','autex','mapas_exploracao','rastros_gps','explanadas','veiculos','motoristas'] LOOP
    EXECUTE format('CREATE POLICY romaneador_manejo ON public.%I FOR ALL TO authenticated USING (public.pode_funcao(empresa_id,''manejo_administrar'')) WITH CHECK (public.pode_funcao(empresa_id,''manejo_administrar''))', tabela);
  END LOOP;
END $migration$;

CREATE POLICY romaneador_toras_manejo ON public.toras FOR ALL TO authenticated
USING (origem = 'manejo' AND public.pode_funcao(empresa_id,'manejo_administrar'))
WITH CHECK (origem = 'manejo' AND public.pode_funcao(empresa_id,'manejo_administrar'));

CREATE POLICY romaneador_cargas_manejo ON public.romaneios FOR ALL TO authenticated
USING (public.pode_funcao(empresa_id,'manejo_administrar'))
WITH CHECK (public.pode_funcao(empresa_id,'manejo_administrar'));

-- Keep the installed RPC bodies, audit, locks, idempotency and stock validation.
-- Only replace the two admin gates for editing/deleting Manejo logs.
DO $migration$
DECLARE definicao text; antiga text := 'public.pode_funcao(_empresa,''usuarios_gerenciar'')'; nova text;
BEGIN
  SELECT pg_get_functiondef('public.registrar_operacao(text,uuid,jsonb,jsonb,jsonb,uuid)'::regprocedure) INTO definicao;
  IF (length(definicao) - length(replace(definicao, antiga, ''))) / length(antiga) <> 2 THEN
    RAISE EXCEPTION 'Definição de registrar_operacao mudou: revisar antes de aplicar';
  END IF;
  nova := $patch$(public.pode_funcao(_empresa,'usuarios_gerenciar') OR (
    public.pode_funcao(_empresa,'manejo_administrar')
    AND NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements_text(_alvos) a(value)
      LEFT JOIN public.toras t ON t.empresa_id = _empresa AND t.plaqueta = a.value::integer
      WHERE t.plaqueta IS NULL OR t.origem IS DISTINCT FROM 'manejo'
    )
  ))$patch$;
  EXECUTE replace(definicao, antiga, nova);

  SELECT pg_get_functiondef('public.excluir_romaneio_toras(uuid,uuid,jsonb)'::regprocedure) INTO definicao;
  IF position(antiga IN definicao) = 0 THEN RAISE EXCEPTION 'Definição de excluir_romaneio_toras mudou'; END IF;
  EXECUTE replace(definicao, antiga, '(public.pode_funcao(_empresa,''usuarios_gerenciar'') OR public.pode_funcao(_empresa,''manejo_administrar''))');
END $migration$;

CREATE OR REPLACE FUNCTION public.excluir_manejo(_autex text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE _emp uuid := public.minha_empresa();
BEGIN
  IF auth.uid() IS NULL OR _emp IS NULL OR NOT public.pode_funcao(_emp,'manejo_administrar') THEN
    RAISE EXCEPTION 'Sem permissão para administrar este manejo';
  END IF;
  IF EXISTS (SELECT 1 FROM public.toras WHERE empresa_id=_emp AND autex=_autex) THEN
    RAISE EXCEPTION 'Este manejo tem toras lançadas e não pode ser excluído';
  END IF;
  DELETE FROM public.mapas_exploracao WHERE empresa_id=_emp AND autex=_autex;
  DELETE FROM public.rastros_gps WHERE empresa_id=_emp AND autex=_autex;
  DELETE FROM public.arvores WHERE empresa_id=_emp AND autex=_autex;
  DELETE FROM public.autex WHERE empresa_id=_emp AND numero=_autex;
END $$;
REVOKE ALL ON FUNCTION public.excluir_manejo(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.excluir_manejo(text) TO authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
