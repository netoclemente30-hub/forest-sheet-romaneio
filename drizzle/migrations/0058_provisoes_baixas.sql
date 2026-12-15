-- RASCUNHO: não aplicar em produção. Ainda não calcula nem valida o saldo
-- devido no servidor, nem concilia histórico anterior ou descontos de folha.
CREATE TABLE public.provisoes_pagamentos (
  operacao_id uuid PRIMARY KEY,
  empresa_id uuid NOT NULL,
  colaborador_id uuid NOT NULL,
  tipo text NOT NULL CHECK (tipo IN ('decimo_primeira','decimo_segunda','ferias','acerto')),
  data_pagamento date NOT NULL,
  valor_centavos bigint NOT NULL CHECK (valor_centavos > 0),
  demonstrativo jsonb NOT NULL CHECK (jsonb_typeof(demonstrativo) = 'object'),
  criado_por uuid NOT NULL REFERENCES auth.users(id),
  criado_em timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE public.provisoes_baixas (
  operacao_id uuid NOT NULL REFERENCES public.provisoes_pagamentos(operacao_id),
  empresa_id uuid NOT NULL,
  colaborador_id uuid NOT NULL,
  rubrica text NOT NULL CHECK (rubrica IN ('decimo','ferias')),
  periodo_inicio date NOT NULL,
  etapa text NOT NULL CHECK (etapa IN ('adiantamento','quitacao')),
  valor_centavos bigint NOT NULL CHECK (valor_centavos > 0),
  UNIQUE (empresa_id,colaborador_id,rubrica,periodo_inicio,etapa),
  CHECK (rubrica <> 'ferias' OR etapa = 'quitacao')
);
--> statement-breakpoint
CREATE UNIQUE INDEX provisoes_acerto_unico ON public.provisoes_pagamentos (empresa_id, colaborador_id) WHERE tipo = 'acerto';
--> statement-breakpoint
ALTER TABLE public.provisoes_pagamentos ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.provisoes_baixas ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON public.provisoes_pagamentos, public.provisoes_baixas FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
GRANT SELECT ON public.provisoes_pagamentos, public.provisoes_baixas TO authenticated;
--> statement-breakpoint
CREATE POLICY provisoes_pagamentos_ler ON public.provisoes_pagamentos FOR SELECT TO authenticated USING (public.pode_fiscal(empresa_id));
--> statement-breakpoint
CREATE POLICY provisoes_pagamentos_restritivo ON public.provisoes_pagamentos AS RESTRICTIVE FOR SELECT TO authenticated USING (public.pode_fiscal(empresa_id));
--> statement-breakpoint
CREATE POLICY provisoes_baixas_ler ON public.provisoes_baixas FOR SELECT TO authenticated USING (public.pode_fiscal(empresa_id));
--> statement-breakpoint
CREATE POLICY provisoes_baixas_restritivo ON public.provisoes_baixas AS RESTRICTIVE FOR SELECT TO authenticated USING (public.pode_fiscal(empresa_id));
--> statement-breakpoint
-- Uma operação contém todas as rubricas baixadas; repetir o UUID exige o mesmo conteúdo.
CREATE FUNCTION public.registrar_baixa_provisao(
  _operacao uuid, _empresa uuid, _colaborador uuid, _tipo text,
  _data date, _valor bigint, _demonstrativo jsonb, _baixas jsonb
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE p public.provisoes_pagamentos%ROWTYPE; b jsonb; soma numeric := 0;
BEGIN
  IF auth.uid() IS NULL OR public.pode_fiscal(_empresa) IS NOT TRUE THEN
    RAISE EXCEPTION 'Sem permissão para esta empresa' USING ERRCODE = '42501';
  END IF;
  IF _operacao IS NULL OR _empresa IS NULL OR _colaborador IS NULL OR _data IS NULL
     OR _tipo IS NULL OR _tipo NOT IN ('decimo_primeira','decimo_segunda','ferias','acerto')
     OR _valor IS NULL OR _valor <= 0 OR jsonb_typeof(_demonstrativo) IS DISTINCT FROM 'object'
     OR jsonb_typeof(_baixas) IS DISTINCT FROM 'array'
     OR (_tipo <> 'acerto' AND jsonb_array_length(_baixas) = 0) THEN
    RAISE EXCEPTION 'Dados de provisão inválidos';
  END IF;
  -- O cadastro financeiro existente é a origem da identidade do colaborador.
  PERFORM 1 FROM public.financeiro_lancamentos f
   WHERE f.empresa_id = _empresa AND f.subaba = 'funcionarios'
     AND f.detalhes->>'tipo_registro' = 'cadastro'
     AND f.detalhes->>'colaborador_id' = _colaborador::text FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Colaborador não encontrado nesta empresa'; END IF;
  SELECT * INTO p FROM public.provisoes_pagamentos WHERE operacao_id = _operacao;
  IF FOUND THEN
    IF p.empresa_id IS DISTINCT FROM _empresa OR p.colaborador_id IS DISTINCT FROM _colaborador
       OR p.tipo IS DISTINCT FROM _tipo OR p.data_pagamento IS DISTINCT FROM _data
       OR p.valor_centavos IS DISTINCT FROM _valor OR p.criado_por IS DISTINCT FROM auth.uid()
       OR p.demonstrativo IS DISTINCT FROM jsonb_build_object('dados',_demonstrativo,'baixas',_baixas) THEN
      RAISE EXCEPTION 'Identificador de operação já utilizado com dados diferentes';
    END IF;
    RETURN _operacao;
  END IF;
  IF EXISTS (SELECT 1 FROM public.provisoes_pagamentos
    WHERE empresa_id = _empresa AND colaborador_id = _colaborador AND tipo = 'acerto') THEN
    RAISE EXCEPTION 'Este colaborador já possui acerto registrado';
  END IF;
  FOR b IN SELECT value FROM jsonb_array_elements(_baixas) LOOP
    IF jsonb_typeof(b) <> 'object' OR b->>'rubrica' IS NULL OR b->>'rubrica' NOT IN ('decimo','ferias')
       OR b->>'etapa' IS NULL OR b->>'etapa' NOT IN ('adiantamento','quitacao')
       OR b->>'periodo_inicio' IS NULL OR b->>'valor_centavos' IS NULL OR (b->>'valor_centavos') !~ '^[1-9][0-9]*$'
       OR (_tipo = 'decimo_primeira' AND (b->>'rubrica' <> 'decimo' OR b->>'etapa' <> 'adiantamento'))
       OR (_tipo = 'decimo_segunda' AND (b->>'rubrica' <> 'decimo' OR b->>'etapa' <> 'quitacao'))
       OR (_tipo = 'ferias' AND (b->>'rubrica' <> 'ferias' OR b->>'etapa' <> 'quitacao'))
       OR (_tipo = 'acerto' AND b->>'etapa' <> 'quitacao')
       OR (b->>'rubrica' = 'decimo' AND to_char((b->>'periodo_inicio')::date, 'MM-DD') <> '01-01') THEN
      RAISE EXCEPTION 'Baixa inválida';
    END IF;
    soma := soma + (b->>'valor_centavos')::numeric;
  END LOOP;
  -- Acerto pode incluir outras verbas, como saldo de salário.
  IF (_tipo <> 'acerto' AND soma <> _valor) OR (_tipo = 'acerto' AND soma > _valor) THEN
    RAISE EXCEPTION 'Total das baixas incompatível com o pagamento';
  END IF;
  INSERT INTO public.provisoes_pagamentos(operacao_id,empresa_id,colaborador_id,tipo,data_pagamento,valor_centavos,demonstrativo,criado_por)
    VALUES (_operacao,_empresa,_colaborador,_tipo,_data,_valor,jsonb_build_object('dados',_demonstrativo,'baixas',_baixas),auth.uid());
  FOR b IN SELECT value FROM jsonb_array_elements(_baixas) LOOP
    INSERT INTO public.provisoes_baixas(operacao_id,empresa_id,colaborador_id,rubrica,periodo_inicio,etapa,valor_centavos)
      VALUES (_operacao,_empresa,_colaborador,b->>'rubrica',(b->>'periodo_inicio')::date,b->>'etapa',(b->>'valor_centavos')::bigint);
  END LOOP;
  RETURN _operacao;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.registrar_baixa_provisao(uuid,uuid,uuid,text,date,bigint,jsonb,jsonb) FROM PUBLIC, anon;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.registrar_baixa_provisao(uuid,uuid,uuid,text,date,bigint,jsonb,jsonb) TO authenticated;
