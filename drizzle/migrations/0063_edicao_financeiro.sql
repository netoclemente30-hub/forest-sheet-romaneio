CREATE OR REPLACE FUNCTION public.financeiro_registrar(_empresa uuid, _operacao uuid, _acao text, _dados jsonb, _log jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE
 anterior public.financeiro_operacoes; venda public.financeiro_receitas; encargo public.financeiro_encargos;
 resultado uuid; valor bigint; inicial bigint; recebido bigint; dia date; texto text; detalhe_auditoria text;
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.pode_fiscal(_empresa),false) OR NOT (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'superadmin')) THEN RAISE EXCEPTION 'Sem permissão para registrar nesta empresa' USING ERRCODE='42501'; END IF;
 IF _operacao IS NULL OR _dados IS NULL OR jsonb_typeof(_dados)<>'object' OR _acao IS NULL OR _acao NOT IN ('venda','receber','encargo','pagar_encargo','editar_venda','editar_encargo') THEN RAISE EXCEPTION 'Operação inválida'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(_empresa::text || ':' || _operacao::text,0));
 SELECT * INTO anterior FROM public.financeiro_operacoes WHERE empresa_id=_empresa AND operacao_id=_operacao;
 IF FOUND THEN
  IF anterior.acao<>_acao OR anterior.dados<>_dados THEN RAISE EXCEPTION 'Chave já utilizada com outros dados'; END IF;
  RETURN anterior.resultado;
 END IF;
 IF _acao IN ('venda','receber','encargo','editar_venda','editar_encargo') AND NOT (_acao='receber' AND _dados->>'quitar'='true') THEN
  texto := _dados->>'valor_centavos';
  IF texto IS NULL OR texto !~ '^[0-9]{1,13}$' THEN RAISE EXCEPTION 'Valor inválido: informe centavos inteiros'; END IF;
  valor := texto::bigint;
  IF valor<1 OR valor>9000000000000 THEN RAISE EXCEPTION 'Valor deve ser positivo e dentro do limite'; END IF;
 END IF;
 IF _acao IN ('venda','receber','editar_venda') THEN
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
 ELSIF _acao='editar_venda' THEN
  IF jsonb_typeof(_dados->'cliente_nome') IS DISTINCT FROM 'string' OR jsonb_typeof(_dados->'cliente_documento') IS DISTINCT FROM 'string' OR jsonb_typeof(_dados->'carga') IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'Informe cliente, documento e carga para editar'; END IF;
  SELECT * INTO venda FROM public.financeiro_receitas WHERE empresa_id=_empresa AND id=(_dados->>'receita_id')::uuid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Venda não encontrada nesta empresa' USING ERRCODE='42501'; END IF;
  SELECT coalesce(sum(valor_centavos),0) INTO recebido FROM public.financeiro_recebimentos WHERE empresa_id=_empresa AND receita_id=venda.id;
  IF valor < recebido THEN RAISE EXCEPTION 'O valor da venda não pode ser menor que o total recebido'; END IF;
  IF EXISTS (SELECT 1 FROM public.financeiro_recebimentos WHERE empresa_id=_empresa AND receita_id=venda.id AND data<dia) THEN RAISE EXCEPTION 'A data da venda não pode ser posterior a um recebimento'; END IF;
  UPDATE public.financeiro_receitas SET cliente_nome=btrim(_dados->>'cliente_nome'), cliente_documento=btrim(coalesce(_dados->>'cliente_documento','')), carga=btrim(_dados->>'carga'), data=dia, valor_centavos=valor WHERE empresa_id=_empresa AND id=venda.id;
  resultado:=venda.id;
  detalhe_auditoria:=format('Venda %s | valor %s -> %s centavos | data %s -> %s | cliente %s -> %s | documento %s -> %s | carga %s -> %s',venda.id,venda.valor_centavos,valor,venda.data,dia,left(venda.cliente_nome,120),left(btrim(_dados->>'cliente_nome'),120),venda.cliente_documento,btrim(_dados->>'cliente_documento'),left(venda.carga,100),left(btrim(_dados->>'carga'),100));
 ELSIF _acao='editar_encargo' THEN
  IF jsonb_typeof(_dados->'competencia') IS DISTINCT FROM 'string' OR jsonb_typeof(_dados->'tipo') IS DISTINCT FROM 'string' OR jsonb_typeof(_dados->'descricao') IS DISTINCT FROM 'string' OR jsonb_typeof(_dados->'vencimento') IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'Informe competência, tipo, descrição e vencimento para editar'; END IF;
  SELECT * INTO encargo FROM public.financeiro_encargos WHERE empresa_id=_empresa AND id=(_dados->>'encargo_id')::uuid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Encargo não encontrado nesta empresa' USING ERRCODE='42501'; END IF;
  IF encargo.pago_em IS NOT NULL AND valor<>encargo.valor_centavos THEN RAISE EXCEPTION 'Não é possível alterar o valor de um encargo já pago'; END IF;
  IF _dados ? 'pago_em' AND nullif(_dados->>'pago_em','')::date IS DISTINCT FROM encargo.pago_em THEN RAISE EXCEPTION 'A edição não altera a data ou situação de pagamento'; END IF;
  UPDATE public.financeiro_encargos SET competencia=(_dados->>'competencia')::date, tipo=_dados->>'tipo', descricao=btrim(_dados->>'descricao'), valor_centavos=valor, vencimento=(_dados->>'vencimento')::date WHERE empresa_id=_empresa AND id=encargo.id;
  resultado:=encargo.id;
  detalhe_auditoria:=format('Encargo %s | valor %s -> %s centavos | competência %s -> %s | tipo %s -> %s | vencimento %s -> %s | descrição %s -> %s',encargo.id,encargo.valor_centavos,valor,encargo.competencia,_dados->>'competencia',encargo.tipo,_dados->>'tipo',encargo.vencimento,_dados->>'vencimento',left(encargo.descricao,160),left(btrim(_dados->>'descricao'),160));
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
 PERFORM public.registrar_evento(_empresa,coalesce(_log,'{}'::jsonb) || jsonb_build_object('acao','Financeiro: '||_acao,'detalhe',coalesce(detalhe_auditoria,resultado::text),'operacao_id',_operacao,'usuario_id',auth.uid()));
 RETURN resultado;
END $fn$;
REVOKE ALL ON FUNCTION public.financeiro_registrar(uuid,uuid,text,jsonb,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.financeiro_registrar(uuid,uuid,text,jsonb,jsonb) TO authenticated,service_role;
NOTIFY pgrst, 'reload schema';
