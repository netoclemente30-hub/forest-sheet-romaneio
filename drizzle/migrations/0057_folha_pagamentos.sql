-- Pagamentos são lançamentos imutáveis. O RPC valida empresa, competência,
-- idempotência e saldo sob bloqueio do fechamento; erros não alteram dados.
CREATE TABLE IF NOT EXISTS public.folha_pagamentos (
  operacao_id uuid PRIMARY KEY,
  empresa_id uuid NOT NULL,
  fechamento_id uuid NOT NULL REFERENCES public.financeiro_lancamentos(id) ON DELETE RESTRICT,
  colaborador_id uuid NOT NULL,
  competencia date NOT NULL CHECK (extract(day FROM competencia) = 1),
  tipo text NOT NULL CHECK (tipo IN ('quinzena', 'adiantamento', 'parcial', 'quitacao')),
  valor numeric(15,2) NOT NULL CHECK (valor > 0),
  data_pagamento date NOT NULL,
  forma text NOT NULL CHECK (length(trim(forma)) BETWEEN 1 AND 100),
  observacao text NOT NULL DEFAULT '' CHECK (length(observacao) <= 500),
  criado_por uuid NOT NULL REFERENCES auth.users(id),
  criado_em timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS folha_pagamentos_empresa_fechamento_idx
  ON public.folha_pagamentos (empresa_id, fechamento_id, criado_em);
--> statement-breakpoint
ALTER TABLE public.folha_pagamentos ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON public.folha_pagamentos FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
GRANT SELECT ON public.folha_pagamentos TO authenticated;
--> statement-breakpoint
DROP POLICY IF EXISTS folha_pagamentos_ler ON public.folha_pagamentos;
--> statement-breakpoint
CREATE POLICY folha_pagamentos_ler ON public.folha_pagamentos FOR SELECT TO authenticated
  USING (public.pode_fiscal(empresa_id));
--> statement-breakpoint

CREATE OR REPLACE FUNCTION public.registrar_pagamento_folha(
  _operacao uuid, _empresa uuid, _fechamento uuid, _colaborador uuid,
  _competencia date, _tipo text, _valor numeric, _data_pagamento date,
  _forma text, _observacao text
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE f public.financeiro_lancamentos%ROWTYPE; p public.folha_pagamentos%ROWTYPE;
        total numeric(15,2); restante numeric(15,2);
BEGIN
  IF auth.uid() IS NULL OR public.pode_fiscal(_empresa) IS NOT TRUE THEN
    RAISE EXCEPTION 'Sem permissão para esta empresa' USING ERRCODE = '42501';
  END IF;
  IF _operacao IS NULL OR _empresa IS NULL OR _fechamento IS NULL OR _colaborador IS NULL
     OR _competencia IS NULL OR extract(day FROM _competencia) <> 1
     OR _tipo NOT IN ('quinzena', 'adiantamento', 'parcial', 'quitacao') OR _tipo IS NULL
     OR _valor IS NULL OR _valor <= 0 OR _valor <> round(_valor,2)
     OR _data_pagamento IS NULL OR _forma IS NULL OR length(trim(_forma)) NOT BETWEEN 1 AND 100
     OR _observacao IS NULL OR length(_observacao) > 500 THEN
    RAISE EXCEPTION 'Dados de pagamento inválidos';
  END IF;
  SELECT * INTO f FROM public.financeiro_lancamentos
    WHERE id = _fechamento AND empresa_id = _empresa FOR UPDATE;
  IF NOT FOUND OR f.subaba IS DISTINCT FROM 'funcionarios' OR f.detalhes->>'tipo_registro' IS DISTINCT FROM 'folha'
     OR f.detalhes->>'colaborador_id' IS DISTINCT FROM _colaborador::text
     OR date_trunc('month', f.data::timestamp)::date IS DISTINCT FROM _competencia THEN
    RAISE EXCEPTION 'Fechamento não encontrado para esta empresa, colaborador e competência';
  END IF;
  SELECT * INTO p FROM public.folha_pagamentos WHERE operacao_id = _operacao;
  IF FOUND THEN
    IF p.empresa_id IS DISTINCT FROM _empresa OR p.fechamento_id IS DISTINCT FROM _fechamento
       OR p.colaborador_id IS DISTINCT FROM _colaborador OR p.competencia IS DISTINCT FROM _competencia
       OR p.tipo IS DISTINCT FROM _tipo OR p.valor IS DISTINCT FROM _valor
       OR p.data_pagamento IS DISTINCT FROM _data_pagamento OR p.forma IS DISTINCT FROM trim(_forma)
       OR p.observacao IS DISTINCT FROM _observacao OR p.criado_por IS DISTINCT FROM auth.uid() THEN
      RAISE EXCEPTION 'Identificador de operação já utilizado com dados diferentes';
    END IF;
    RETURN p.operacao_id;
  END IF;
  IF f.valor IS NULL OR f.valor::text IN ('NaN', 'Infinity', '-Infinity') OR f.valor < 0 THEN RAISE EXCEPTION 'Fechamento sem líquido válido'; END IF;
  IF f.status IS DISTINCT FROM 'pendente' OR EXISTS (SELECT 1 FROM public.folha_pagamentos WHERE fechamento_id = f.id AND tipo = 'quitacao') THEN
    RAISE EXCEPTION 'Competência já quitada';
  END IF;
  SELECT COALESCE(sum(valor), 0) INTO total FROM public.folha_pagamentos WHERE fechamento_id = f.id AND empresa_id = _empresa;
  restante := round(f.valor::numeric, 2) - total;
  IF _valor > restante THEN RAISE EXCEPTION 'Pagamento supera o saldo disponível'; END IF;
  IF _tipo = 'quitacao' AND _valor <> restante THEN RAISE EXCEPTION 'A quitação deve corresponder ao saldo restante'; END IF;
  INSERT INTO public.folha_pagamentos (operacao_id,empresa_id,fechamento_id,colaborador_id,competencia,tipo,valor,data_pagamento,forma,observacao,criado_por)
    VALUES (_operacao,_empresa,_fechamento,_colaborador,_competencia,_tipo,_valor,_data_pagamento,trim(_forma),_observacao,auth.uid());
  RETURN _operacao;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.registrar_pagamento_folha(uuid,uuid,uuid,uuid,date,text,numeric,date,text,text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.registrar_pagamento_folha(uuid,uuid,uuid,uuid,date,text,numeric,date,text,text) TO authenticated;
--> statement-breakpoint

-- Depois de pagar, alterações no cálculo exigem fluxo próprio de correção auditada.
CREATE OR REPLACE FUNCTION public.proteger_fechamento_com_pagamentos()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.folha_pagamentos WHERE fechamento_id = OLD.id) THEN
    RAISE EXCEPTION 'Fechamento com pagamentos não pode ser alterado ou excluído';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.proteger_fechamento_com_pagamentos() FROM PUBLIC;
--> statement-breakpoint
DROP TRIGGER IF EXISTS proteger_fechamento_com_pagamentos ON public.financeiro_lancamentos;
--> statement-breakpoint
CREATE TRIGGER proteger_fechamento_com_pagamentos BEFORE UPDATE OR DELETE ON public.financeiro_lancamentos
  FOR EACH ROW EXECUTE FUNCTION public.proteger_fechamento_com_pagamentos();
--> statement-breakpoint
NOTIFY pgrst, 'reload schema';
