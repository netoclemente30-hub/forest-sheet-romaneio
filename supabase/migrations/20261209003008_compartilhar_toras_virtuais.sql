-- Simulações somente: nunca referenciadas por estoque físico, DOF ou créditos.
-- company_id referencia a mesma empresa usada por empresa_id nas toras físicas.
BEGIN;

CREATE TABLE public.toras_virtuais (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES public.empresas(id),
  autex text NOT NULL CHECK (length(btrim(autex)) > 0),
  arvore_numero integer NOT NULL CHECK (arvore_numero > 0),
  secao text NOT NULL CHECK (secao ~ '^[A-Z0-9_-]{1,12}$'),
  tipo text NOT NULL DEFAULT 'virtual' CHECK (tipo = 'virtual'),
  dados jsonb NOT NULL CHECK (jsonb_typeof(dados) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT toras_virtuais_identidade UNIQUE (company_id, autex, arvore_numero, secao),
  CONSTRAINT toras_virtuais_dados_identidade CHECK (
    dados ?& ARRAY['id','empresaId','autex','arvore','secao'] AND
    dados->>'id' = id::text AND dados->>'empresaId' = company_id::text AND
    dados->>'autex' = autex AND (dados->>'arvore')::integer = arvore_numero AND dados->>'secao' = secao
  )
);

-- Recibos atômicos impedem replay de uma inclusão já removida em outro aparelho.
CREATE TABLE public.toras_virtuais_operacoes (
  company_id uuid NOT NULL REFERENCES public.empresas(id),
  id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (company_id, id)
);

ALTER TABLE public.toras_virtuais ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.toras_virtuais_operacoes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.toras_virtuais, public.toras_virtuais_operacoes FROM anon;
GRANT SELECT, INSERT, DELETE ON public.toras_virtuais TO authenticated;
GRANT SELECT, INSERT ON public.toras_virtuais_operacoes TO authenticated;

CREATE POLICY virtuais_ler ON public.toras_virtuais FOR SELECT TO authenticated
USING (public.pode_funcao(company_id, 'toras_ver') OR public.pode_funcao(company_id, 'informacoes_ver') OR public.pode_funcao(company_id, 'mapa_ver'));
CREATE POLICY virtuais_criar ON public.toras_virtuais FOR INSERT TO authenticated
WITH CHECK (public.pode_funcao(company_id, 'toras_lancar') OR public.pode_funcao(company_id, 'usuarios_gerenciar'));
CREATE POLICY virtuais_excluir ON public.toras_virtuais FOR DELETE TO authenticated
USING (public.pode_funcao(company_id, 'toras_lancar') OR public.pode_funcao(company_id, 'usuarios_gerenciar'));
CREATE POLICY virtuais_recibos_ler ON public.toras_virtuais_operacoes FOR SELECT TO authenticated
USING (public.pode_funcao(company_id, 'toras_lancar') OR public.pode_funcao(company_id, 'usuarios_gerenciar'));
CREATE POLICY virtuais_recibos_criar ON public.toras_virtuais_operacoes FOR INSERT TO authenticated
WITH CHECK (public.pode_funcao(company_id, 'toras_lancar') OR public.pode_funcao(company_id, 'usuarios_gerenciar'));

CREATE FUNCTION public.sincronizar_toras_virtuais(
  _company uuid, _operacao uuid, _toras jsonb, _remover jsonb, _log jsonb
) RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE t jsonb; campo text; quantidade integer;
BEGIN
  IF auth.uid() IS NULL OR NOT (public.pode_funcao(_company, 'toras_lancar') OR public.pode_funcao(_company, 'usuarios_gerenciar')) THEN
    RAISE EXCEPTION 'Empresa ou cargo não autorizado' USING ERRCODE = '42501';
  END IF;
  IF _operacao IS NULL OR _company IS NULL OR _toras IS NULL OR _remover IS NULL
    OR jsonb_typeof(_toras) <> 'array' OR jsonb_typeof(_remover) <> 'array' THEN
    RAISE EXCEPTION 'Operação virtual inválida' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.toras_virtuais_operacoes(company_id, id) VALUES (_company, _operacao)
    ON CONFLICT (company_id, id) DO NOTHING;
  GET DIAGNOSTICS quantidade = ROW_COUNT;
  IF quantidade = 0 THEN RETURN; END IF;

  FOR t IN SELECT value FROM jsonb_array_elements(_toras) LOOP
    IF (t->>'empresaId')::uuid IS DISTINCT FROM _company OR NOT (t ?& ARRAY['id','criadaEm','autex','arvore','secao','especie','percentualProjetado','volumeProjetado','dTopo1','dTopo2','dPe1','dPe2','comprimento']) THEN
      RAISE EXCEPTION 'Seção virtual de outra empresa ou incompleta' USING ERRCODE = '22023';
    END IF;
    FOREACH campo IN ARRAY ARRAY['percentualProjetado','volumeProjetado','dTopo1','dTopo2','dPe1','dPe2','comprimento'] LOOP
      IF jsonb_typeof(t->campo) IS DISTINCT FROM 'number' OR (t->>campo)::numeric <= 0 THEN
        RAISE EXCEPTION 'Medida virtual inválida: %', campo USING ERRCODE = '22023';
      END IF;
    END LOOP;
    IF (t->>'percentualProjetado')::numeric NOT BETWEEN 1 AND 150 OR jsonb_typeof(t->'especie') IS DISTINCT FROM 'string' THEN
      RAISE EXCEPTION 'Projeção virtual inválida' USING ERRCODE = '22023';
    END IF;
    INSERT INTO public.toras_virtuais(id, company_id, autex, arvore_numero, secao, dados, created_at)
    VALUES ((t->>'id')::uuid, _company, t->>'autex', (t->>'arvore')::integer, t->>'secao', t, (t->>'criadaEm')::timestamptz)
    ON CONFLICT (company_id, autex, arvore_numero, secao) DO NOTHING;
  END LOOP;
  FOR t IN SELECT value FROM jsonb_array_elements(_remover) LOOP
    IF (t->>'empresaId')::uuid IS DISTINCT FROM _company THEN
      RAISE EXCEPTION 'Exclusão virtual de outra empresa' USING ERRCODE = '42501';
    END IF;
    DELETE FROM public.toras_virtuais WHERE company_id = _company
      AND autex = t->>'autex' AND arvore_numero = (t->>'arvore')::integer AND secao = t->>'secao';
  END LOOP;
  PERFORM public.registrar_evento(_company, coalesce(_log, '{}'::jsonb) || jsonb_build_object(
    'operacao_id', _operacao, 'acao', 'Simulações virtuais',
    'detalhe', jsonb_array_length(_toras) || ' inclusões / ' || jsonb_array_length(_remover) || ' exclusões virtuais; sem alteração de estoque'));
END $$;
REVOKE ALL ON FUNCTION public.sincronizar_toras_virtuais(uuid, uuid, jsonb, jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sincronizar_toras_virtuais(uuid, uuid, jsonb, jsonb, jsonb) TO authenticated;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.toras_virtuais;
  END IF;
END $$;
COMMIT;
