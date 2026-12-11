CREATE OR REPLACE FUNCTION public.sincronizar_toras_virtuais(
  _company uuid, _operacao uuid, _toras jsonb, _remover jsonb, _log jsonb
) RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE t jsonb; campo text; quantidade integer;
  c jsonb; reverter boolean; em timestamptz; atual jsonb; alvo uuid; snap timestamptz;
  alterados integer := 0; mantidos integer := 0; ausentes integer := 0;
  iso constant text := '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]+)?(Z|[+-][0-9]{2}:?[0-9]{2})$';
BEGIN
  IF auth.uid() IS NULL OR NOT (public.pode_funcao(_company, 'toras_lancar') OR public.pode_funcao(_company, 'usuarios_gerenciar')) THEN
    RAISE EXCEPTION 'Empresa ou cargo não autorizado' USING ERRCODE = '42501';
  END IF;
  IF _operacao IS NULL OR _company IS NULL OR _toras IS NULL OR _remover IS NULL
    OR jsonb_typeof(_toras) <> 'array' OR jsonb_typeof(_remover) <> 'array' THEN
    RAISE EXCEPTION 'Operação virtual inválida' USING ERRCODE = '22023';
  END IF;

  -- Conclusão por romaneio simulado: não confirma Sinaflor nem gera romaneio oficial.
  IF _log IS NOT NULL AND jsonb_typeof(_log) = 'object' AND _log ? 'conclusao_romaneio' THEN
    c := _log->'conclusao_romaneio';
    IF jsonb_typeof(c) IS DISTINCT FROM 'object' OR jsonb_typeof(c->'em') IS DISTINCT FROM 'string' OR (c->>'em') !~ iso THEN
      RAISE EXCEPTION 'Conclusão de romaneio inválida' USING ERRCODE = '22023';
    END IF;
    BEGIN
      em := (c->>'em')::timestamptz;
    EXCEPTION WHEN others THEN
      RAISE EXCEPTION 'Data da conclusão de romaneio inválida' USING ERRCODE = '22023';
    END;
    IF em IS NULL OR NOT isfinite(em) THEN
      RAISE EXCEPTION 'Data da conclusão de romaneio inválida' USING ERRCODE = '22023';
    END IF;
    IF jsonb_array_length(_remover) <> 0 OR jsonb_array_length(_toras) = 0 THEN
      RAISE EXCEPTION 'Conclusão de romaneio exige seções selecionadas e nenhuma exclusão' USING ERRCODE = '22023';
    END IF;

    FOR t IN SELECT value FROM jsonb_array_elements(_toras) LOOP
      IF jsonb_typeof(t) IS DISTINCT FROM 'object'
        OR NOT (t ?& ARRAY['id','empresaId','criadaEm','autex','arvore','secao','especie','percentualProjetado','volumeProjetado','dTopo1','dTopo2','dPe1','dPe2','comprimento'])
        OR jsonb_typeof(t->'empresaId') IS DISTINCT FROM 'string' OR (t->>'empresaId')::uuid IS DISTINCT FROM _company
        OR jsonb_typeof(t->'autex') IS DISTINCT FROM 'string' OR length(btrim(t->>'autex')) = 0
        OR jsonb_typeof(t->'secao') IS DISTINCT FROM 'string'
        OR jsonb_typeof(t->'arvore') IS DISTINCT FROM 'number' OR (t->>'arvore') !~ '^[1-9][0-9]{0,8}$' THEN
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
    END LOOP;

    INSERT INTO public.toras_virtuais_operacoes(company_id, id) VALUES (_company, _operacao)
      ON CONFLICT (company_id, id) DO NOTHING;
    GET DIAGNOSTICS quantidade = ROW_COUNT;
    IF quantidade = 0 THEN RETURN; END IF;

    FOR t IN SELECT value FROM jsonb_array_elements(_toras)
      ORDER BY value->>'autex', (value->>'arvore')::integer, value->>'secao' LOOP
      SELECT v.id, v.dados INTO alvo, atual FROM public.toras_virtuais v
        WHERE v.company_id = _company AND v.autex = t->>'autex'
          AND v.arvore_numero = (t->>'arvore')::integer AND v.secao = t->>'secao'
        FOR UPDATE;
      IF NOT FOUND THEN ausentes := ausentes + 1; CONTINUE; END IF;
      IF jsonb_typeof(atual->'concluidaEm') = 'string' THEN mantidos := mantidos + 1; CONTINUE; END IF;
      UPDATE public.toras_virtuais v
        SET dados = v.dados || jsonb_build_object('concluidaEm', c->'em', 'concluidaPor', auth.uid()::text)
        WHERE v.id = alvo AND v.company_id = _company;
      GET DIAGNOSTICS quantidade = ROW_COUNT;
      IF quantidade <> 1 THEN
        RAISE EXCEPTION 'Empresa ou cargo não autorizado' USING ERRCODE = '42501';
      END IF;
      alterados := alterados + 1;
    END LOOP;

    PERFORM public.registrar_evento(_company, _log || jsonb_build_object(
      'operacao_id', _operacao,
      'acao', 'Conclusão por romaneio simulado (virtuais)',
      'detalhe', alterados || ' seções concluídas / ' || mantidos || ' sem mudança / ' || ausentes || ' já excluídas; sem Sinaflor, romaneio oficial ou alteração de estoque'));
    RETURN;
  END IF;

  -- Modo confirmação Sinaflor: _toras traz os snapshots completos originais das seções escolhidas.
  IF _log IS NOT NULL AND jsonb_typeof(_log) = 'object' AND _log ? 'confirmacao_sinaflor' THEN
    c := _log->'confirmacao_sinaflor';
    IF jsonb_typeof(c) IS DISTINCT FROM 'object' OR jsonb_typeof(c->'reverter') IS DISTINCT FROM 'boolean'
      OR jsonb_typeof(c->'em') IS DISTINCT FROM 'string' OR (c->>'em') !~ iso THEN
      RAISE EXCEPTION 'Confirmação Sinaflor inválida' USING ERRCODE = '22023';
    END IF;
    BEGIN
      em := (c->>'em')::timestamptz;
    EXCEPTION WHEN others THEN
      RAISE EXCEPTION 'Data da confirmação Sinaflor inválida' USING ERRCODE = '22023';
    END;
    IF em IS NULL OR NOT isfinite(em) THEN
      RAISE EXCEPTION 'Data da confirmação Sinaflor inválida' USING ERRCODE = '22023';
    END IF;
    reverter := (c->>'reverter')::boolean;
    IF jsonb_array_length(_remover) <> 0 OR jsonb_array_length(_toras) = 0 THEN
      RAISE EXCEPTION 'Confirmação Sinaflor exige seções selecionadas e nenhuma exclusão' USING ERRCODE = '22023';
    END IF;

    FOR t IN SELECT value FROM jsonb_array_elements(_toras) LOOP
      IF jsonb_typeof(t) IS DISTINCT FROM 'object'
        OR NOT (t ?& ARRAY['id','empresaId','criadaEm','autex','arvore','secao','especie','percentualProjetado','volumeProjetado','dTopo1','dTopo2','dPe1','dPe2','comprimento'])
        OR jsonb_typeof(t->'empresaId') IS DISTINCT FROM 'string' OR (t->>'empresaId')::uuid IS DISTINCT FROM _company
        OR jsonb_typeof(t->'autex') IS DISTINCT FROM 'string' OR length(btrim(t->>'autex')) = 0
        OR jsonb_typeof(t->'secao') IS DISTINCT FROM 'string'
        OR jsonb_typeof(t->'arvore') IS DISTINCT FROM 'number' OR (t->>'arvore') !~ '^[1-9][0-9]{0,8}$' THEN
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
      IF t ? 'lancadaEm' AND jsonb_typeof(t->'lancadaEm') <> 'null' THEN
        IF jsonb_typeof(t->'lancadaEm') <> 'string' OR (t->>'lancadaEm') !~ iso THEN
          RAISE EXCEPTION 'Data de lançamento do snapshot inválida' USING ERRCODE = '22023';
        END IF;
        BEGIN
          snap := (t->>'lancadaEm')::timestamptz;
        EXCEPTION WHEN others THEN
          RAISE EXCEPTION 'Data de lançamento do snapshot inválida' USING ERRCODE = '22023';
        END;
      END IF;
    END LOOP;

    INSERT INTO public.toras_virtuais_operacoes(company_id, id) VALUES (_company, _operacao)
      ON CONFLICT (company_id, id) DO NOTHING;
    GET DIAGNOSTICS quantidade = ROW_COUNT;
    IF quantidade = 0 THEN RETURN; END IF;

    FOR t IN SELECT value FROM jsonb_array_elements(_toras)
      ORDER BY value->>'autex', (value->>'arvore')::integer, value->>'secao' LOOP
      SELECT v.id, v.dados INTO alvo, atual FROM public.toras_virtuais v
        WHERE v.company_id = _company AND v.autex = t->>'autex'
          AND v.arvore_numero = (t->>'arvore')::integer AND v.secao = t->>'secao'
        FOR UPDATE;
      IF NOT FOUND THEN ausentes := ausentes + 1; CONTINUE; END IF;
      IF NOT reverter THEN
        IF jsonb_typeof(atual->'lancadaEm') = 'string' THEN mantidos := mantidos + 1; CONTINUE; END IF;
        UPDATE public.toras_virtuais v
          SET dados = v.dados || jsonb_build_object('lancadaEm', c->'em', 'lancadaPor', auth.uid()::text)
          WHERE v.id = alvo AND v.company_id = _company;
      ELSE
        IF jsonb_typeof(atual->'lancadaEm') IS DISTINCT FROM 'string' THEN mantidos := mantidos + 1; CONTINUE; END IF;
        IF jsonb_typeof(t->'lancadaEm') IS DISTINCT FROM 'string'
          OR (atual->>'lancadaEm')::timestamptz IS DISTINCT FROM (t->>'lancadaEm')::timestamptz THEN
          RAISE EXCEPTION 'Conflito: a confirmação Sinaflor da árvore % seção % (AUTEX %) mudou em outro aparelho', t->>'arvore', t->>'secao', t->>'autex'
            USING ERRCODE = 'SF409';
        END IF;
        UPDATE public.toras_virtuais v
          SET dados = v.dados || jsonb_build_object('lancadaEm', NULL, 'lancadaPor', NULL)
          WHERE v.id = alvo AND v.company_id = _company;
      END IF;
      GET DIAGNOSTICS quantidade = ROW_COUNT;
      IF quantidade <> 1 THEN
        RAISE EXCEPTION 'Empresa ou cargo não autorizado' USING ERRCODE = '42501';
      END IF;
      alterados := alterados + 1;
    END LOOP;

    PERFORM public.registrar_evento(_company, _log || jsonb_build_object(
      'operacao_id', _operacao,
      'acao', CASE WHEN reverter THEN 'Reversão de confirmação Sinaflor (virtuais)' ELSE 'Confirmação Sinaflor (virtuais)' END,
      'detalhe', alterados || CASE WHEN reverter THEN ' seções voltaram a pendente' ELSE ' seções confirmadas' END
        || ' / ' || mantidos || ' sem mudança / ' || ausentes || ' já excluídas; sem alteração de estoque'));
    RETURN;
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