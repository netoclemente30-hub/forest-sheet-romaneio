DO $$
DECLARE v numeric; bloqueou boolean := false;
BEGIN
 IF public.cubagem_smalian_tora(67,58,50,53,5.2) <> 1.3393 OR public.cubagem_smalian_tora(73,68,67,62,7.6) <> 2.7250 THEN RAISE EXCEPTION 'Cubagem não coincide com Smalian'; END IF;
 IF public.cubagem_smalian_tora(NULL,58,50,53,5.2) IS NOT NULL THEN RAISE EXCEPTION 'Medida ausente foi inventada'; END IF;
 CREATE TEMP TABLE toras ON COMMIT DROP AS SELECT * FROM public.toras WITH NO DATA;
 INSERT INTO pg_temp.toras(plaqueta,d_topo1,d_topo2,d_pe1,d_pe2,comprimento,volume) VALUES(1,67,58,50,53,5.2,1.2682);
 CREATE TRIGGER testar_cubagem BEFORE INSERT OR UPDATE ON pg_temp.toras FOR EACH ROW EXECUTE FUNCTION public.garantir_cubagem_tora();
 BEGIN
  UPDATE pg_temp.toras SET romaneio_id = gen_random_uuid() WHERE plaqueta=1;
 EXCEPTION WHEN raise_exception THEN bloqueou := true;
 END;
 IF NOT bloqueou THEN RAISE EXCEPTION 'Carregamento legado divergente não foi bloqueado'; END IF;
 UPDATE pg_temp.toras SET especie='Teste' WHERE plaqueta=1;
 SELECT volume INTO v FROM pg_temp.toras WHERE plaqueta=1;
 IF v <> 1.2682 THEN RAISE EXCEPTION 'Histórico foi alterado sem edição de medida'; END IF;
 UPDATE pg_temp.toras SET d_pe2=46 WHERE plaqueta=1;
 UPDATE pg_temp.toras SET d_pe2=53 WHERE plaqueta=1;
 SELECT volume INTO v FROM pg_temp.toras WHERE plaqueta=1;
 IF v <> 1.3393 THEN RAISE EXCEPTION 'Edição não recalculou'; END IF;
 INSERT INTO pg_temp.toras(plaqueta,d_topo1,d_topo2,d_pe1,d_pe2,comprimento,volume) VALUES(2,67,58,50,53,5.2,1.2682),(3,NULL,NULL,NULL,NULL,NULL,2.5);
 SELECT volume INTO v FROM pg_temp.toras WHERE plaqueta=2;
 IF v <> 1.3393 THEN RAISE EXCEPTION 'Novo lançamento não recalculou'; END IF;
 SELECT volume INTO v FROM pg_temp.toras WHERE plaqueta=3;
 IF v <> 2.5 THEN RAISE EXCEPTION 'Saldo sem medidas foi alterado'; END IF;
 CREATE TEMP TABLE toras_aguardando ON COMMIT DROP AS SELECT * FROM public.toras_aguardando WITH NO DATA;
 CREATE TRIGGER testar_cubagem BEFORE INSERT OR UPDATE ON pg_temp.toras_aguardando FOR EACH ROW EXECUTE FUNCTION public.garantir_cubagem_tora();
 INSERT INTO pg_temp.toras_aguardando(d_topo1,d_topo2,d_pe1,d_pe2,comprimento,volume) VALUES(67,58,50,53,5.2,1.2682);
 SELECT volume INTO v FROM pg_temp.toras_aguardando LIMIT 1;
 IF v <> 1.3393 THEN RAISE EXCEPTION 'Tora aguardando não recalculou'; END IF;
END $$;