CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA extensions;

ALTER TABLE "public"."leads_motoboys" DROP CONSTRAINT IF EXISTS check_leads_motoboys_status;
UPDATE "public"."leads_motoboys" SET status = 'BANCO_TALENTOS' WHERE status = 'APROVADO';
ALTER TABLE "public"."leads_motoboys" ADD CONSTRAINT check_leads_motoboys_status
    CHECK (status IN ('NOVO', 'EM_CONTATO', 'ENTREVISTA_DOCUMENTOS', 'CONTRATADO', 'BANCO_TALENTOS', 'DESCARTADO'));

ALTER TABLE "public"."leads_clientes" DROP CONSTRAINT IF EXISTS check_leads_clientes_status;
ALTER TABLE "public"."leads_clientes" ADD CONSTRAINT check_leads_clientes_status
    CHECK (status IN ('NOVO', 'EM_CONTATO', 'PROPOSTA_ENVIADA', 'NEGOCIACAO', 'FECHADO', 'PERDIDO', 'ARQUIVADO'));

ALTER TABLE "public"."leads_motoboys" ADD COLUMN IF NOT EXISTS "cidade_normalizada" character varying(120);
ALTER TABLE "public"."leads_motoboys" ADD COLUMN IF NOT EXISTS "ultimo_envio_site_em" timestamp with time zone;
ALTER TABLE "public"."leads_clientes" ADD COLUMN IF NOT EXISTS "ultimo_envio_site_em" timestamp with time zone;

UPDATE "public"."leads_motoboys" SET cidade_normalizada = lower(extensions.unaccent(trim(cidade))) WHERE cidade IS NOT NULL;
UPDATE "public"."leads_motoboys" SET ultimo_envio_site_em = created_at WHERE origem = 'SITE';
UPDATE "public"."leads_clientes" SET ultimo_envio_site_em = created_at WHERE origem = 'SITE';

CREATE INDEX IF NOT EXISTS idx_leads_motoboys_cidade_normalizada ON "public"."leads_motoboys" (cidade_normalizada);
CREATE INDEX IF NOT EXISTS idx_leads_motoboys_envio_site ON "public"."leads_motoboys" (telefone_normalizado, ultimo_envio_site_em);
CREATE INDEX IF NOT EXISTS idx_leads_clientes_envio_site ON "public"."leads_clientes" (telefone_normalizado, ultimo_envio_site_em);
