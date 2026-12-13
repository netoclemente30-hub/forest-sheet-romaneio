-- Catálogo consultável pela sessão autenticada; a RLS continua controlando escritas.
DROP POLICY IF EXISTS "todos leem empresas" ON public.empresas;
CREATE POLICY "todos leem empresas" ON public.empresas
  FOR SELECT TO authenticated USING (true);

-- Permite que a contagem administrativa observe toras de todas as empresas.
-- Leituras de outros perfis continuam limitadas pelas políticas existentes.
DROP POLICY IF EXISTS "superadmin le toras todas empresas" ON public.toras;
CREATE POLICY "superadmin le toras todas empresas" ON public.toras
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'superadmin'));
