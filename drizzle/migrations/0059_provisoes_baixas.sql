-- RASCUNHO: não aplicar em produção. Apenas o 13º de 2026 tem limite
-- preliminar; férias e acerto permanecem bloqueados e exigem implementação.
CREATE TABLE public.provisoes_pagamentos (
  operacao_id uuid PRIMARY KEY,
  empresa_id uuid NOT NULL,
  colaborador_id uuid NOT NULL,
  tipo text NOT NULL CHECK (tipo IN ('decimo_primeira','decimo_segunda','ferias','acerto')),
  data_pagamento date NOT NULL,
  valor_centavos bigint NOT NULL CHECK (valor_centavos > 0),
  origem text NOT NULL DEFAULT 'pagamento' CHECK (origem IN ('pagamento','historico')),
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
  cadastro public.financeiro_lancamentos%ROWTYPE;
  admissao date; salario numeric; bruto numeric; inss numeric;
  pagos numeric; limite numeric; avos integer; inicio_ano date;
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
  IF COALESCE(_demonstrativo->>'origem','pagamento') NOT IN ('pagamento','historico') THEN
    RAISE EXCEPTION 'Origem da operação inválida';
  END IF;
  IF _data > current_date THEN RAISE EXCEPTION 'Data de pagamento futura não é permitida'; END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(_empresa::text || ':' || _colaborador::text, 0));
  -- O cadastro financeiro existente é a origem da identidade do colaborador.
  SELECT f.* INTO cadastro FROM public.financeiro_lancamentos f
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
  -- Enquanto as demais rubricas não têm apuração transacional, falhar fechado.
  IF _tipo NOT IN ('decimo_primeira', 'decimo_segunda') THEN
    RAISE EXCEPTION 'Cálculo seguro desta modalidade ainda não está disponível';
  END IF;
  IF extract(year FROM _data) <> 2026 OR jsonb_array_length(_baixas) <> 1 THEN
    RAISE EXCEPTION 'A apuração exige uma competência com tabela previdenciária disponível';
  END IF;
  IF COALESCE(cadastro.detalhes->>'salario_base','') !~ '^\d+(\.\d{1,2})?$'
     OR COALESCE(cadastro.detalhes->>'data_admissao','') !~ '^\d{4}-\d{2}-\d{2}$' THEN
    RAISE EXCEPTION 'Cadastro sem salário ou data de admissão válidos';
  END IF;
  salario := (cadastro.detalhes->>'salario_base')::numeric;
  admissao := (cadastro.detalhes->>'data_admissao')::date;
  IF salario <= 0 OR salario > 10000000 OR admissao > _data THEN
    RAISE EXCEPTION 'Salário ou admissão incompatíveis';
  END IF;
  inicio_ano := date_trunc('year', _data::timestamp)::date;
  IF EXISTS (SELECT 1 FROM public.presencas_diarias pd
    WHERE pd.empresa_id = _empresa AND pd.colaborador_id IS NULL
      AND pd.status = 'falta_dia_todo'
      AND pd.data BETWEEN GREATEST(admissao,inicio_ano) AND _data) THEN
    RAISE EXCEPTION 'Há presenças sem identificação na empresa; confira antes de calcular';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.presencas_diarias x
    WHERE x.empresa_id = _empresa AND x.colaborador_id = _colaborador
      AND x.data BETWEEN GREATEST(admissao,inicio_ano) AND _data
    GROUP BY x.data
    HAVING bool_or(x.status = 'falta_dia_todo') AND bool_or(x.status = 'falta_justificada')
  ) THEN RAISE EXCEPTION 'Presenças contraditórias; confira antes de calcular'; END IF;
  SELECT count(*)::integer INTO avos FROM generate_series(inicio_ano::timestamp,
      date_trunc('month',_data::timestamp), interval '1 month') mes
  WHERE (
    LEAST((mes + interval '1 month - 1 day')::date,_data)
      - GREATEST(mes::date,admissao) + 1
    - (SELECT count(DISTINCT pd.data)::integer FROM public.presencas_diarias pd
       WHERE pd.empresa_id = _empresa AND pd.colaborador_id = _colaborador
         AND pd.status = 'falta_dia_todo'
         AND pd.data BETWEEN GREATEST(mes::date,admissao)
             AND LEAST((mes + interval '1 month - 1 day')::date,_data))
  ) >= 15;
  bruto := round(salario * 100 * avos / 12);
  SELECT COALESCE(sum(pb.valor_centavos),0) INTO pagos
  FROM public.provisoes_baixas pb WHERE pb.empresa_id = _empresa
    AND pb.colaborador_id = _colaborador AND pb.rubrica = 'decimo'
    AND pb.periodo_inicio = inicio_ano AND pb.etapa = 'adiantamento';
  IF _tipo = 'decimo_primeira' THEN
    IF EXISTS (SELECT 1 FROM public.provisoes_baixas pb WHERE pb.empresa_id = _empresa
      AND pb.colaborador_id = _colaborador AND pb.rubrica = 'decimo'
      AND pb.periodo_inicio = inicio_ano AND pb.etapa = 'quitacao') THEN
      RAISE EXCEPTION 'Décimo terceiro já quitado';
    END IF;
    limite := round(bruto / 2);
  ELSE
    -- Tabela progressiva da competência 2026, em centavos.
    inss := round(LEAST(bruto,162100)*0.075
      + GREATEST(LEAST(bruto,290284)-162100,0)*0.09
      + GREATEST(LEAST(bruto,435427)-290284,0)*0.12
      + GREATEST(LEAST(bruto,847555)-435427,0)*0.14);
    limite := GREATEST(0, bruto - inss - pagos);
  END IF;
  IF (_baixas->0->>'periodo_inicio') IS DISTINCT FROM inicio_ano::text OR _valor > limite THEN
    RAISE EXCEPTION 'Pagamento supera o saldo devido ou está fora da competência';
  END IF;
  IF _tipo = 'decimo_segunda' AND _valor <> limite THEN
    RAISE EXCEPTION 'A segunda parcela deve quitar o saldo devido';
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
  INSERT INTO public.provisoes_pagamentos(operacao_id,empresa_id,colaborador_id,tipo,data_pagamento,valor_centavos,origem,demonstrativo,criado_por)
    VALUES (_operacao,_empresa,_colaborador,_tipo,_data,_valor,COALESCE(_demonstrativo->>'origem','pagamento'),jsonb_build_object('dados',_demonstrativo,'baixas',_baixas),auth.uid());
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

--> statement-breakpoint
NOTIFY pgrst, 'reload schema';
