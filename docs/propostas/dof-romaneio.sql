-- Proposta para revisão. Não aplicar automaticamente em produção.
BEGIN;
CREATE TABLE IF NOT EXISTS public.dof_romaneio (
  empresa_id uuid NOT NULL,
  romaneio_id uuid NOT NULL REFERENCES public.romaneios(id),
  numero text NOT NULL CHECK (length(btrim(numero)) BETWEEN 1 AND 100),
  alterado_em timestamptz NOT NULL DEFAULT now(),
  alterado_por uuid NOT NULL REFERENCES auth.users(id),
  PRIMARY KEY (empresa_id, romaneio_id)
);
CREATE TABLE IF NOT EXISTS public.dof_romaneio_historico (
  operacao_id uuid PRIMARY KEY,
  empresa_id uuid NOT NULL,
  romaneio_id uuid NOT NULL REFERENCES public.romaneios(id),
  anterior text,
  novo text NOT NULL,
  usuario_id uuid NOT NULL REFERENCES auth.users(id),
  alterado_em timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.dof_romaneio ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dof_romaneio_historico ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.dof_romaneio, public.dof_romaneio_historico FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.dof_romaneio, public.dof_romaneio_historico TO authenticated;
CREATE POLICY dof_leitura ON public.dof_romaneio FOR SELECT TO authenticated
  USING (public.pode_funcao(empresa_id, 'toras_ver') OR public.pode_fiscal(empresa_id));
CREATE POLICY dof_historico_leitura ON public.dof_romaneio_historico FOR SELECT TO authenticated
  USING (public.pode_funcao(empresa_id, 'toras_ver') OR public.pode_fiscal(empresa_id));
CREATE OR REPLACE FUNCTION public.registrar_dof_romaneio(
  _empresa uuid, _romaneio uuid, _numero text, _anterior text, _operacao uuid
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE atual text; id_real uuid; quantidade integer; anterior_evento public.dof_romaneio_historico%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR NOT public.pode_fiscal(_empresa) THEN
    RAISE EXCEPTION 'Sem permissão para registrar DOF nesta empresa' USING ERRCODE = '42501';
  END IF;
  IF _operacao IS NULL OR _numero IS NULL OR length(btrim(_numero)) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Número ou operação inválida' USING ERRCODE = '22023';
  END IF;
  SELECT count(*) INTO quantidade FROM public.romaneios
    WHERE empresa_id = _empresa AND (id = _romaneio OR operacao_id = _romaneio);
  IF quantidade <> 1 THEN RAISE EXCEPTION 'Romaneio não encontrado ou vínculo ambíguo nesta empresa' USING ERRCODE = 'P0002'; END IF;
  SELECT id INTO id_real FROM public.romaneios
    WHERE empresa_id = _empresa AND (id = _romaneio OR operacao_id = _romaneio) FOR UPDATE;
  SELECT * INTO anterior_evento FROM public.dof_romaneio_historico WHERE operacao_id = _operacao;
  IF FOUND THEN
    IF anterior_evento.empresa_id = _empresa AND anterior_evento.romaneio_id = id_real
       AND anterior_evento.novo = btrim(_numero) AND anterior_evento.anterior IS NOT DISTINCT FROM _anterior
       AND anterior_evento.usuario_id = auth.uid() THEN RETURN id_real; END IF;
    RAISE EXCEPTION 'Identificador de operação já utilizado' USING ERRCODE = '23505';
  END IF;
  SELECT numero INTO atual FROM public.dof_romaneio WHERE empresa_id = _empresa AND romaneio_id = id_real;
  IF atual IS DISTINCT FROM _anterior THEN RAISE EXCEPTION 'DOF alterado em outro aparelho; confira antes de reenviar' USING ERRCODE = 'P0001'; END IF;
  INSERT INTO public.dof_romaneio(empresa_id, romaneio_id, numero, alterado_por)
    VALUES (_empresa, id_real, btrim(_numero), auth.uid())
    ON CONFLICT (empresa_id, romaneio_id) DO UPDATE SET numero = EXCLUDED.numero, alterado_por = EXCLUDED.alterado_por, alterado_em = now();
  INSERT INTO public.dof_romaneio_historico(operacao_id, empresa_id, romaneio_id, anterior, novo, usuario_id)
    VALUES (_operacao, _empresa, id_real, atual, btrim(_numero), auth.uid());
  RETURN id_real;
END;
$$;
REVOKE ALL ON FUNCTION public.registrar_dof_romaneio(uuid,uuid,text,text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.registrar_dof_romaneio(uuid,uuid,text,text,uuid) TO authenticated;
COMMIT;
