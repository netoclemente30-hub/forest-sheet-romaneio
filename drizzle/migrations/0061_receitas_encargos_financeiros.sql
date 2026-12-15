CREATE TABLE public.financeiro_receitas (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), empresa_id uuid NOT NULL REFERENCES public.empresas(id), cliente_nome text NOT NULL CHECK(length(btrim(cliente_nome)) BETWEEN 1 AND 200), cliente_documento text NOT NULL DEFAULT '' CHECK(length(cliente_documento)<=40), carga text NOT NULL CHECK(length(btrim(carga)) BETWEEN 1 AND 200), data date NOT NULL, valor_centavos bigint NOT NULL CHECK(valor_centavos BETWEEN 1 AND 9000000000000), criado_por uuid NOT NULL, criado_em timestamptz NOT NULL DEFAULT now(), UNIQUE(empresa_id,id)
);
CREATE INDEX financeiro_receitas_empresa_data ON public.financeiro_receitas(empresa_id,data,id);
CREATE TABLE public.financeiro_recebimentos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), empresa_id uuid NOT NULL REFERENCES public.empresas(id), receita_id uuid NOT NULL, data date NOT NULL, valor_centavos bigint NOT NULL CHECK(valor_centavos BETWEEN 1 AND 9000000000000), historico text NOT NULL CHECK(length(btrim(historico)) BETWEEN 1 AND 1000), criado_por uuid NOT NULL, criado_em timestamptz NOT NULL DEFAULT now(), FOREIGN KEY(empresa_id,receita_id) REFERENCES public.financeiro_receitas(empresa_id,id)
);
CREATE INDEX financeiro_recebimentos_receita ON public.financeiro_recebimentos(receita_id);
CREATE INDEX financeiro_recebimentos_empresa_data ON public.financeiro_recebimentos(empresa_id,data,id);
CREATE TABLE public.financeiro_encargos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), empresa_id uuid NOT NULL REFERENCES public.empresas(id), competencia date NOT NULL CHECK(extract(day FROM competencia)=1), tipo text NOT NULL CHECK(tipo IN ('INSS','FGTS','Impostos','Outros')), descricao text NOT NULL CHECK(length(btrim(descricao)) BETWEEN 1 AND 1000), valor_centavos bigint NOT NULL CHECK(valor_centavos BETWEEN 1 AND 9000000000000), vencimento date NOT NULL, pago_em date, criado_por uuid NOT NULL, criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX financeiro_encargos_empresa_competencia ON public.financeiro_encargos(empresa_id,competencia,id);
CREATE TABLE public.financeiro_operacoes (
 empresa_id uuid NOT NULL REFERENCES public.empresas(id), operacao_id uuid NOT NULL, acao text NOT NULL, dados jsonb NOT NULL, resultado uuid NOT NULL, criado_em timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(empresa_id,operacao_id)
);
GRANT SELECT ON public.financeiro_receitas, public.financeiro_recebimentos, public.financeiro_encargos TO authenticated;
GRANT ALL ON public.financeiro_receitas, public.financeiro_recebimentos, public.financeiro_encargos, public.financeiro_operacoes TO service_role;
ALTER TABLE public.financeiro_receitas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financeiro_recebimentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financeiro_encargos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financeiro_operacoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY receitas_ler ON public.financeiro_receitas FOR SELECT TO authenticated USING(public.pode_fiscal(empresa_id));
CREATE POLICY recebimentos_ler ON public.financeiro_recebimentos FOR SELECT TO authenticated USING(public.pode_fiscal(empresa_id));
CREATE POLICY encargos_ler ON public.financeiro_encargos FOR SELECT TO authenticated USING(public.pode_fiscal(empresa_id));
CREATE POLICY operacoes_ler ON public.financeiro_operacoes FOR SELECT TO authenticated USING(public.pode_fiscal(empresa_id));
CREATE FUNCTION public.financeiro_registrar(_empresa uuid, _operacao uuid, _acao text, _dados jsonb, _log jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE
 anterior public.financeiro_operacoes; venda public.financeiro_receitas; encargo public.financeiro_encargos;
 resultado uuid; valor bigint; inicial bigint; recebido bigint; dia date; texto text;
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.pode_fiscal(_empresa),false) OR NOT (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'superadmin')) THEN RAISE EXCEPTION 'Sem permissão para registrar nesta empresa' USING ERRCODE='42501'; END IF;
 IF _operacao IS NULL OR _dados IS NULL OR jsonb_typeof(_dados)<>'object' OR _acao NOT IN ('venda','receber','encargo','pagar_encargo') THEN RAISE EXCEPTION 'Operação inválida'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(_empresa::text || ':' || _operacao::text,0));
 SELECT * INTO anterior FROM public.financeiro_operacoes WHERE empresa_id=_empresa AND operacao_id=_operacao;
 IF FOUND THEN
  IF anterior.acao<>_acao OR anterior.dados<>_dados THEN RAISE EXCEPTION 'Chave já utilizada com outros dados'; END IF;
  RETURN anterior.resultado;
 END IF;
 IF _acao IN ('venda','receber','encargo') AND NOT (_acao='receber' AND _dados->>'quitar'='true') THEN
  texto := _dados->>'valor_centavos';
  IF texto IS NULL OR texto !~ '^[0-9]{1,13}$' THEN RAISE EXCEPTION 'Valor inválido: informe centavos inteiros'; END IF;
  valor := texto::bigint;
  IF valor<1 OR valor>9000000000000 THEN RAISE EXCEPTION 'Valor deve ser positivo e dentro do limite'; END IF;
 END IF;
 IF _acao IN ('venda','receber') THEN
  dia := (_dados->>'data')::date;
  IF dia IS NULL THEN RAISE EXCEPTION 'Informe a data'; END IF;
 END IF;
 IF _acao='venda' THEN
  texto:=_dados->>'inicial_centavos';
  IF texto IS NULL OR texto !~ '^[0-9]{1,13}$' THEN RAISE EXCEPTION 'Recebimento inicial inválido'; END IF;
  inicial:=texto::bigint;
  IF inicial>valor THEN RAISE EXCEPTION 'Recebimento acima do saldo'; END IF;
  INSERT INTO public.financeiro_receitas(empresa_id,cliente_nome,cliente_documento,carga,data,valor_centavos,criado_por) VALUES(_empresa,btrim(_dados->>'cliente_nome'),btrim(coalesce(_dados->>'cliente_documento','')),btrim(_dados->>'carga'),dia,valor,auth.uid()) RETURNING id INTO resultado;
  IF inicial>0 THEN
   INSERT INTO public.financeiro_recebimentos(empresa_id,receita_id,data,valor_centavos,historico,criado_por) VALUES(_empresa,resultado,dia,inicial,'Recebimento inicial',auth.uid());
  END IF;
 ELSIF _acao='receber' THEN
  SELECT * INTO venda FROM public.financeiro_receitas WHERE empresa_id=_empresa AND id=(_dados->>'receita_id')::uuid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Venda não encontrada nesta empresa' USING ERRCODE='42501'; END IF;
  IF dia<venda.data THEN RAISE EXCEPTION 'Recebimento anterior à venda'; END IF;
  SELECT coalesce(sum(valor_centavos),0) INTO recebido FROM public.financeiro_recebimentos WHERE empresa_id=_empresa AND receita_id=venda.id;
  IF _dados->>'quitar'='true' THEN valor:=venda.valor_centavos-recebido; END IF;
  IF valor IS NULL OR valor<=0 OR valor>venda.valor_centavos-recebido THEN RAISE EXCEPTION 'Recebimento acima do saldo ou venda já quitada'; END IF;
  INSERT INTO public.financeiro_recebimentos(empresa_id,receita_id,data,valor_centavos,historico,criado_por) VALUES(_empresa,venda.id,dia,valor,btrim(_dados->>'historico'),auth.uid()) RETURNING id INTO resultado;
 ELSIF _acao='encargo' THEN
  INSERT INTO public.financeiro_encargos(empresa_id,competencia,tipo,descricao,valor_centavos,vencimento,pago_em,criado_por) VALUES(_empresa,(_dados->>'competencia')::date,_dados->>'tipo',btrim(_dados->>'descricao'),valor,(_dados->>'vencimento')::date,nullif(_dados->>'pago_em','')::date,auth.uid()) RETURNING id INTO resultado;
 ELSE
  SELECT * INTO encargo FROM public.financeiro_encargos WHERE empresa_id=_empresa AND id=(_dados->>'encargo_id')::uuid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Encargo não encontrado nesta empresa' USING ERRCODE='42501'; END IF;
  IF encargo.pago_em IS NOT NULL THEN RAISE EXCEPTION 'Encargo já pago'; END IF;
  dia:=(_dados->>'pago_em')::date;
  IF dia IS NULL THEN RAISE EXCEPTION 'Informe a data do pagamento'; END IF;
  UPDATE public.financeiro_encargos SET pago_em=dia WHERE empresa_id=_empresa AND id=encargo.id;
  resultado:=encargo.id;
 END IF;
 INSERT INTO public.financeiro_operacoes(empresa_id,operacao_id,acao,dados,resultado) VALUES(_empresa,_operacao,_acao,_dados,resultado);
 PERFORM public.registrar_evento(_empresa,coalesce(_log,'{}'::jsonb) || jsonb_build_object('acao','Financeiro: '||_acao,'detalhe',resultado::text,'operacao_id',_operacao,'usuario_id',auth.uid()));
 RETURN resultado;
END $fn$;
REVOKE ALL ON FUNCTION public.financeiro_registrar(uuid,uuid,text,jsonb,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.financeiro_registrar(uuid,uuid,text,jsonb,jsonb) TO authenticated,service_role;
CREATE FUNCTION public.financeiro_totais(_empresa uuid,_inicio date,_fim date) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $fn$
 SELECT jsonb_build_object(
 'vendido', (SELECT coalesce(sum(valor_centavos),0) FROM public.financeiro_receitas WHERE empresa_id=_empresa AND data BETWEEN _inicio AND _fim),
 'recebido', (SELECT coalesce(sum(valor_centavos),0) FROM public.financeiro_recebimentos WHERE empresa_id=_empresa AND data BETWEEN _inicio AND _fim),
 'a_receber', (SELECT coalesce(sum(valor_centavos),0) FROM public.financeiro_receitas WHERE empresa_id=_empresa AND data<=_fim) - (SELECT coalesce(sum(valor_centavos),0) FROM public.financeiro_recebimentos WHERE empresa_id=_empresa AND data<=_fim),
 'encargos_previstos', (SELECT coalesce(sum(valor_centavos),0) FROM public.financeiro_encargos WHERE empresa_id=_empresa AND competencia BETWEEN _inicio AND _fim),
 'encargos_pagos', (SELECT coalesce(sum(valor_centavos),0) FROM public.financeiro_encargos WHERE empresa_id=_empresa AND pago_em BETWEEN _inicio AND _fim),
 'encargos_pendentes', (SELECT coalesce(sum(valor_centavos),0) FROM public.financeiro_encargos WHERE empresa_id=_empresa AND competencia<=_fim AND (pago_em IS NULL OR pago_em>_fim))
 )
$fn$;
REVOKE ALL ON FUNCTION public.financeiro_totais(uuid,date,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.financeiro_totais(uuid,date,date) TO authenticated,service_role;
NOTIFY pgrst,'reload schema';