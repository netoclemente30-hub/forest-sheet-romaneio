CREATE TABLE public.provisoes_pagamentos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 empresa_id uuid NOT NULL DEFAULT public.minha_empresa() REFERENCES public.empresas(id),
 colaborador_id uuid NOT NULL,
 tipo text NOT NULL CHECK (tipo IN ('decimo_1','decimo_2','decimo_unico','ferias','acerto')),
 referencia_ano_ou_periodo text NOT NULL CHECK (length(trim(referencia_ano_ou_periodo)) BETWEEN 1 AND 100),
 valor_bruto numeric(15,2) NOT NULL CHECK (valor_bruto >= 0 AND valor_bruto::text NOT IN ('NaN','Infinity','-Infinity')),
 desconto_inss numeric(15,2) NOT NULL DEFAULT 0 CHECK (desconto_inss >= 0 AND desconto_inss::text NOT IN ('NaN','Infinity','-Infinity')),
 valor_liquido numeric(15,2) NOT NULL CHECK (valor_liquido > 0 AND valor_liquido <= valor_bruto AND valor_liquido::text NOT IN ('NaN','Infinity','-Infinity')),
 dias_ferias integer NOT NULL DEFAULT 0 CHECK (dias_ferias BETWEEN 0 AND 30),
 abono_pecuniario boolean NOT NULL DEFAULT false,
 motivo_desligamento text,
 eh_historico boolean NOT NULL DEFAULT false,
 chave_idempotencia uuid NOT NULL,
 observacoes text NOT NULL DEFAULT '' CHECK (length(observacoes) <= 10000),
 pago_em date NOT NULL,
 registrado_por uuid NOT NULL DEFAULT auth.uid(),
 criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX provisoes_pagamentos_empresa_chave_uidx ON public.provisoes_pagamentos(empresa_id,chave_idempotencia);
CREATE INDEX provisoes_pagamentos_empresa_colaborador_idx ON public.provisoes_pagamentos(empresa_id,colaborador_id,criado_em,id);
GRANT SELECT, INSERT ON public.provisoes_pagamentos TO authenticated;
GRANT ALL ON public.provisoes_pagamentos TO service_role;
ALTER TABLE public.provisoes_pagamentos ENABLE ROW LEVEL SECURITY;
CREATE POLICY provisoes_pagamentos_ler ON public.provisoes_pagamentos FOR SELECT TO authenticated USING (true);
CREATE POLICY provisoes_pagamentos_registrar ON public.provisoes_pagamentos FOR INSERT TO authenticated WITH CHECK (registrado_por = (select auth.uid()));
CREATE POLICY provisoes_empresa_restritivo ON public.provisoes_pagamentos AS RESTRICTIVE FOR ALL TO authenticated USING (public.pode_fiscal(empresa_id)) WITH CHECK (public.pode_fiscal(empresa_id));
CREATE FUNCTION public.validar_provisao_colaborador() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
 IF NEW.registrado_por IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Autor inválido' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.financeiro_lancamentos f WHERE f.empresa_id=NEW.empresa_id AND f.subaba='funcionarios' AND f.detalhes->>'colaborador_id'=NEW.colaborador_id::text) THEN RAISE EXCEPTION 'Colaborador não pertence à empresa'; END IF;
 RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.validar_provisao_colaborador() FROM PUBLIC;
CREATE TRIGGER validar_provisao_colaborador BEFORE INSERT ON public.provisoes_pagamentos FOR EACH ROW EXECUTE FUNCTION public.validar_provisao_colaborador();
CREATE FUNCTION public.registrar_provisao_pagamento(_dados jsonb, _log jsonb) RETURNS public.provisoes_pagamentos LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE p public.provisoes_pagamentos%ROWTYPE; existente public.provisoes_pagamentos%ROWTYPE;
BEGIN
 p := jsonb_populate_record(NULL::public.provisoes_pagamentos, _dados);
 IF auth.uid() IS NULL OR public.pode_fiscal(p.empresa_id) IS NOT TRUE THEN RAISE EXCEPTION 'Sem permissão para esta empresa' USING ERRCODE='42501'; END IF;
 IF p.chave_idempotencia IS NULL THEN RAISE EXCEPTION 'Operação sem identificação'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p.empresa_id::text || p.chave_idempotencia::text,0));
 SELECT * INTO existente FROM public.provisoes_pagamentos WHERE empresa_id=p.empresa_id AND chave_idempotencia=p.chave_idempotencia;
 IF FOUND THEN
  IF (to_jsonb(existente)-'id'-'criado_em'-'registrado_por') IS DISTINCT FROM (to_jsonb(p)-'id'-'criado_em'-'registrado_por') THEN RAISE EXCEPTION 'Identificador reutilizado com dados diferentes'; END IF;
  RETURN existente;
 END IF;
 INSERT INTO public.provisoes_pagamentos(empresa_id,colaborador_id,tipo,referencia_ano_ou_periodo,valor_bruto,desconto_inss,valor_liquido,dias_ferias,abono_pecuniario,motivo_desligamento,eh_historico,chave_idempotencia,observacoes,pago_em)
 VALUES(p.empresa_id,p.colaborador_id,p.tipo,p.referencia_ano_ou_periodo,p.valor_bruto,p.desconto_inss,p.valor_liquido,p.dias_ferias,p.abono_pecuniario,p.motivo_desligamento,p.eh_historico,p.chave_idempotencia,p.observacoes,p.pago_em) RETURNING * INTO existente;
 PERFORM public.registrar_evento(p.empresa_id,coalesce(_log,'{}'::jsonb) || jsonb_build_object('usuario_id',auth.uid(),'acao','Pagamento de provisão','detalhe',p.tipo || ' · ' || p.referencia_ano_ou_periodo || ' · ' || p.valor_liquido::text));
 RETURN existente;
END; $$;
REVOKE ALL ON FUNCTION public.registrar_provisao_pagamento(jsonb,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_provisao_pagamento(jsonb,jsonb) TO authenticated;
NOTIFY pgrst, 'reload schema';