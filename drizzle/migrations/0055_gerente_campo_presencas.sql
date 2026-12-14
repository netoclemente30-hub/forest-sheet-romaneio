-- Proposta para revisão: não aplicada. Depende de pode_funcao, pode_fiscal,
-- has_role, minha_empresa, empresa_usuarios e funcoes_funcionarios existentes.
CREATE OR REPLACE FUNCTION public.pode_operar_cadastro_arvore(_empresa uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT auth.uid() IS NOT NULL AND _empresa IS NOT NULL AND (
    public.pode_funcao(_empresa, 'usuarios_gerenciar') OR (
      EXISTS (SELECT 1 FROM public.empresa_usuarios eu
              WHERE eu.user_id = auth.uid() AND eu.empresa_id = _empresa)
      AND EXISTS (SELECT 1 FROM public.funcoes_funcionarios f
                  WHERE f.user_id = auth.uid() AND f.empresa_id = _empresa
                    AND f.funcao = 'gerente_escritorio')
    )
  );
$$;
REVOKE ALL ON FUNCTION public.pode_operar_cadastro_arvore(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.pode_operar_cadastro_arvore(uuid) TO authenticated;

DROP POLICY IF EXISTS funcao_arvores_criar ON public.arvores;
CREATE POLICY funcao_arvores_criar ON public.arvores FOR INSERT TO authenticated
  WITH CHECK (public.pode_operar_cadastro_arvore(empresa_id));
DROP POLICY IF EXISTS funcao_arvores_editar ON public.arvores;
CREATE POLICY funcao_arvores_editar ON public.arvores FOR UPDATE TO authenticated
  USING (public.pode_funcao(empresa_id, 'mapa_abater') OR public.pode_operar_cadastro_arvore(empresa_id))
  WITH CHECK (public.pode_funcao(empresa_id, 'mapa_abater') OR public.pode_operar_cadastro_arvore(empresa_id));

CREATE OR REPLACE FUNCTION public.restringir_edicao_arvore_por_cargo()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  IF NEW.empresa_id IS DISTINCT FROM OLD.empresa_id THEN
    RAISE EXCEPTION 'A empresa de uma árvore não pode ser alterada';
  END IF;
  IF public.pode_operar_cadastro_arvore(NEW.empresa_id) THEN RETURN NEW; END IF;
  IF NOT public.pode_funcao(NEW.empresa_id, 'mapa_abater') THEN
    RAISE EXCEPTION 'Seu cargo não pode editar árvores';
  END IF;
  IF (to_jsonb(NEW) - ARRAY['latitude','longitude','gps_precisao','localizado_em','abatida_em','nao_abatida_motivo','nao_abatida_em'])
     IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['latitude','longitude','gps_precisao','localizado_em','abatida_em','nao_abatida_motivo','nao_abatida_em']) THEN
    RAISE EXCEPTION 'Cortador não pode alterar cadastro, AUTEX ou medidas da árvore';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.pode_registrar_presenca(_empresa uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT auth.uid() IS NOT NULL AND _empresa IS NOT NULL AND (
    public.pode_funcao(_empresa, 'serraria_operar') OR (
      EXISTS (SELECT 1 FROM public.empresa_usuarios eu
              WHERE eu.user_id = auth.uid() AND eu.empresa_id = _empresa)
      AND EXISTS (SELECT 1 FROM public.funcoes_funcionarios f
                  WHERE f.user_id = auth.uid() AND f.empresa_id = _empresa
                    AND f.funcao = 'gerente_escritorio')
    )
  );
$$;
REVOKE ALL ON FUNCTION public.pode_registrar_presenca(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.pode_registrar_presenca(uuid) TO authenticated;

CREATE TABLE IF NOT EXISTS public.presencas_diarias (
  id uuid PRIMARY KEY,
  empresa_id uuid NOT NULL DEFAULT public.minha_empresa(),
  registrado_por uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id),
  colaborador_id uuid,
  funcionario text NOT NULL CHECK (length(trim(funcionario)) BETWEEN 2 AND 120),
  data date NOT NULL,
  turno text NOT NULL CHECK (turno IN ('08h', '14h')),
  status text NOT NULL CHECK (status IN ('presente', 'meio_dia', 'falta_dia_todo', 'falta_justificada')),
  justificativa text,
  criado_em timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, funcionario, data, turno)
);
ALTER TABLE public.presencas_diarias ADD COLUMN IF NOT EXISTS colaborador_id uuid;
CREATE INDEX IF NOT EXISTS presencas_diarias_empresa_colaborador_data_idx
  ON public.presencas_diarias (empresa_id, colaborador_id, data);

-- Interrompe a migration se uma tabela anterior não tiver os campos esperados.
DO $$
DECLARE faltantes text;
BEGIN
  SELECT string_agg(c.nome, ', ') INTO faltantes
  FROM unnest(ARRAY['id','empresa_id','registrado_por','funcionario','data','turno','status','justificativa','criado_em']) AS c(nome)
  WHERE NOT EXISTS (SELECT 1 FROM information_schema.columns i
    WHERE i.table_schema = 'public' AND i.table_name = 'presencas_diarias' AND i.column_name = c.nome);
  IF faltantes IS NOT NULL THEN RAISE EXCEPTION 'presencas_diarias incompatível; faltam: %', faltantes; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint c WHERE c.conrelid = 'public.presencas_diarias'::regclass
    AND c.contype = 'u' AND pg_get_constraintdef(c.oid) = 'UNIQUE (empresa_id, funcionario, data, turno)') THEN
    RAISE EXCEPTION 'presencas_diarias precisa da chave única de empresa, funcionário, data e turno';
  END IF;
END;
$$;
ALTER TABLE public.presencas_diarias ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public.presencas_diarias TO authenticated;
DROP POLICY IF EXISTS presencas_diarias_ler ON public.presencas_diarias;
DROP POLICY IF EXISTS presencas_diarias_registrar ON public.presencas_diarias;
DROP POLICY IF EXISTS presencas_diarias_corrigir ON public.presencas_diarias;
CREATE POLICY presencas_diarias_ler ON public.presencas_diarias FOR SELECT TO authenticated
  USING (public.pode_registrar_presenca(empresa_id) OR public.pode_fiscal(empresa_id));
CREATE POLICY presencas_diarias_registrar ON public.presencas_diarias FOR INSERT TO authenticated
  WITH CHECK (registrado_por = auth.uid() AND public.pode_registrar_presenca(empresa_id));
CREATE POLICY presencas_diarias_corrigir ON public.presencas_diarias FOR UPDATE TO authenticated
  USING (public.pode_registrar_presenca(empresa_id))
  WITH CHECK (registrado_por = auth.uid() AND public.pode_registrar_presenca(empresa_id));

-- Continua restringindo acesso mesmo se houver outras políticas permissivas.
DROP POLICY IF EXISTS presencas_empresa_restritivo ON public.presencas_diarias;
CREATE POLICY presencas_empresa_restritivo ON public.presencas_diarias AS RESTRICTIVE
  FOR ALL TO authenticated USING (public.pode_registrar_presenca(empresa_id) OR public.pode_fiscal(empresa_id))
  WITH CHECK (registrado_por = auth.uid() AND public.pode_registrar_presenca(empresa_id));

-- Fiscal e financeiro já usam pode_fiscal, que exige vínculo, exceto superadmin.
-- Esta política restritiva garante a mesma verificação em todas as políticas existentes.
DROP POLICY IF EXISTS financeiro_empresa_restritivo ON public.financeiro_lancamentos;
CREATE POLICY financeiro_empresa_restritivo ON public.financeiro_lancamentos AS RESTRICTIVE
  FOR ALL TO authenticated USING (public.pode_fiscal(empresa_id))
  WITH CHECK (public.pode_fiscal(empresa_id));
