ALTER TABLE "public"."ausencias_manuais"
    ADD COLUMN IF NOT EXISTS "colaborador_cliente_id" bigint REFERENCES "public"."colaborador_clientes"("id") ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS "criado_por" uuid REFERENCES "public"."usuarios"("id") ON DELETE SET NULL;

UPDATE "public"."ausencias_manuais" am
SET "colaborador_cliente_id" = oc."colaborador_cliente_id"
FROM (
    SELECT o."colaborador_id", o."data_ocorrencia", MIN(o."colaborador_cliente_id") AS "colaborador_cliente_id"
    FROM "public"."ocorrencias" o
    JOIN "public"."tipos_ocorrencia" t ON t."id" = o."tipo_id"
    WHERE UPPER(TRIM(t."descricao")) = 'SEM ATIVIDADE'
      AND o."colaborador_cliente_id" IS NOT NULL
    GROUP BY o."colaborador_id", o."data_ocorrencia"
    HAVING COUNT(DISTINCT o."colaborador_cliente_id") = 1
) oc
WHERE am."colaborador_cliente_id" IS NULL
  AND oc."colaborador_id" = am."usuario_id"
  AND oc."data_ocorrencia" = am."data_referencia";

UPDATE "public"."ausencias_manuais" am
SET "colaborador_cliente_id" = cc."colaborador_cliente_id"
FROM (
    SELECT a."id" AS "ausencia_id", MIN(c."id") AS "colaborador_cliente_id"
    FROM "public"."ausencias_manuais" a
    JOIN "public"."colaborador_clientes" c ON c."colaborador_id" = a."usuario_id"
    WHERE a."colaborador_cliente_id" IS NULL
      AND (c."data_inicio" IS NULL OR c."data_inicio"::date <= a."data_referencia")
      AND (c."data_fim" IS NULL OR c."data_fim"::date >= a."data_referencia")
    GROUP BY a."id"
    HAVING COUNT(*) = 1
) cc
WHERE am."id" = cc."ausencia_id";

ALTER TABLE "public"."ausencias_manuais" DROP CONSTRAINT IF EXISTS "ausencias_manuais_usuario_id_data_referencia_key";
ALTER TABLE "public"."ausencias_manuais"
    ADD CONSTRAINT "ausencias_manuais_usuario_turno_data_key" UNIQUE NULLS NOT DISTINCT ("usuario_id", "colaborador_cliente_id", "data_referencia");

CREATE INDEX IF NOT EXISTS "idx_ausencias_manuais_data_referencia" ON "public"."ausencias_manuais" USING "btree" ("data_referencia");

CREATE TABLE IF NOT EXISTS "public"."tentativas_inicio_bloqueadas" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "usuario_id" uuid NOT NULL REFERENCES "public"."usuarios"("id") ON DELETE CASCADE,
    "colaborador_cliente_id" bigint REFERENCES "public"."colaborador_clientes"("id") ON DELETE SET NULL,
    "ausencia_manual_id" uuid REFERENCES "public"."ausencias_manuais"("id") ON DELETE SET NULL,
    "data_referencia" date NOT NULL,
    "tentado_em" timestamp with time zone DEFAULT "now"() NOT NULL,
    "latitude" double precision,
    "longitude" double precision,
    "precisao_metros" double precision,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);

ALTER TABLE "public"."tentativas_inicio_bloqueadas" DISABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS "idx_tentativas_inicio_bloqueadas_data" ON "public"."tentativas_inicio_bloqueadas" USING "btree" ("data_referencia");
CREATE INDEX IF NOT EXISTS "idx_tentativas_inicio_bloqueadas_usuario" ON "public"."tentativas_inicio_bloqueadas" USING "btree" ("usuario_id", "data_referencia");
