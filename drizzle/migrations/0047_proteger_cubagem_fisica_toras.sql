CREATE OR REPLACE FUNCTION public.cubagem_smalian_tora(_df1 numeric, _df2 numeric, _df3 numeric, _df4 numeric, _c numeric) RETURNS numeric LANGUAGE sql IMMUTABLE STRICT SET search_path = '' AS $$ SELECT CASE WHEN _df1 > 0 AND _df2 > 0 AND _df3 > 0 AND _df4 > 0 AND _c > 0 AND _df1::text NOT IN ('NaN','Infinity') AND _df2::text NOT IN ('NaN','Infinity') AND _df3::text NOT IN ('NaN','Infinity') AND _df4::text NOT IN ('NaN','Infinity') AND _c::text NOT IN ('NaN','Infinity') THEN round(((pi() * power(((_df1 + _df2)::double precision / 200) / 2, 2) + pi() * power(((_df3 + _df4)::double precision / 200) / 2, 2)) / 2 * _c::double precision)::numeric, 4) ELSE NULL END $$;
REVOKE ALL ON FUNCTION public.cubagem_smalian_tora(numeric,numeric,numeric,numeric,numeric) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cubagem_smalian_tora(numeric,numeric,numeric,numeric,numeric) TO authenticated, service_role;
CREATE OR REPLACE FUNCTION public.garantir_cubagem_tora() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE calculado numeric; mudou_medicao boolean;
BEGIN
 calculado := public.cubagem_smalian_tora(NEW.d_topo1,NEW.d_topo2,NEW.d_pe1,NEW.d_pe2,NEW.comprimento);
 IF TG_OP = 'INSERT' THEN mudou_medicao := true;
 ELSE mudou_medicao := ROW(NEW.d_topo1,NEW.d_topo2,NEW.d_pe1,NEW.d_pe2,NEW.comprimento,NEW.volume) IS DISTINCT FROM ROW(OLD.d_topo1,OLD.d_topo2,OLD.d_pe1,OLD.d_pe2,OLD.comprimento,OLD.volume);
 END IF;
 IF calculado IS NOT NULL AND mudou_medicao THEN NEW.volume := calculado; END IF;
 IF TG_TABLE_NAME = 'toras' AND calculado IS NOT NULL THEN
   IF TG_OP = 'INSERT' THEN
     IF NEW.romaneio_id IS NOT NULL AND NEW.volume IS DISTINCT FROM calculado THEN RAISE EXCEPTION 'Cubagem divergente na plaqueta %. Confira e salve a tora antes de carregar.', NEW.plaqueta; END IF;
   ELSIF NEW.romaneio_id IS NOT NULL AND NEW.romaneio_id IS DISTINCT FROM OLD.romaneio_id AND NEW.volume IS DISTINCT FROM calculado THEN
     RAISE EXCEPTION 'Cubagem divergente na plaqueta %. Confira e salve a tora antes de carregar.', NEW.plaqueta;
   END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.garantir_cubagem_tora() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.garantir_cubagem_tora() TO authenticated, service_role;
CREATE TRIGGER garantir_cubagem_fisica BEFORE INSERT OR UPDATE ON public.toras FOR EACH ROW EXECUTE FUNCTION public.garantir_cubagem_tora();
CREATE TRIGGER garantir_cubagem_fisica BEFORE INSERT OR UPDATE ON public.toras_aguardando FOR EACH ROW EXECUTE FUNCTION public.garantir_cubagem_tora();