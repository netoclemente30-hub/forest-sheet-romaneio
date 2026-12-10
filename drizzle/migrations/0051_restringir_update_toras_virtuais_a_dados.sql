-- A permissão padrão do banco dava UPDATE na tabela inteira; com a política virtuais_confirmar
-- isso permitiria trocar identidade/empresa. Somente dados (lancadaEm/lancadaPor) pode mudar.
REVOKE UPDATE ON public.toras_virtuais FROM authenticated;
GRANT UPDATE (dados) ON public.toras_virtuais TO authenticated;