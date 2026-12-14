-- Route belongs to the existing company-scoped AUTEX. Existing RLS still applies.
ALTER TABLE public.autex ADD COLUMN IF NOT EXISTS rota_padrao text NOT NULL DEFAULT '';
NOTIFY pgrst, 'reload schema';
