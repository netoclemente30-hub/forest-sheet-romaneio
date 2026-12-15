ALTER POLICY provisoes_pagamentos_ler ON public.provisoes_pagamentos
  USING (public.pode_fiscal(empresa_id));

NOTIFY pgrst, 'reload schema';