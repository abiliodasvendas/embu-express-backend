ALTER TABLE "public"."leads_motoboys" ADD COLUMN IF NOT EXISTS "bairro_normalizada" character varying(120);

UPDATE "public"."leads_motoboys" SET bairro_normalizada = lower(extensions.unaccent(trim(bairro))) WHERE bairro IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_leads_motoboys_bairro_normalizada ON "public"."leads_motoboys" (bairro_normalizada);
