ALTER TABLE "public"."colaborador_itens"
    ADD COLUMN IF NOT EXISTS "data_alocacao" date,
    ADD COLUMN IF NOT EXISTS "data_devolucao" date,
    ADD COLUMN IF NOT EXISTS "devolvido_por" uuid,
    ADD COLUMN IF NOT EXISTS "observacao_devolucao" text;

UPDATE "public"."colaborador_itens"
SET "data_alocacao" = ("created_at" AT TIME ZONE 'America/Sao_Paulo')::date
WHERE "data_alocacao" IS NULL;

ALTER TABLE "public"."colaborador_itens"
    ALTER COLUMN "data_alocacao" SET DEFAULT CURRENT_DATE,
    ALTER COLUMN "data_alocacao" SET NOT NULL;

ALTER TABLE ONLY "public"."colaborador_itens"
    ADD CONSTRAINT "fk_colaborador_itens_devolvido_por" FOREIGN KEY ("devolvido_por") REFERENCES "public"."usuarios"("id") ON DELETE SET NULL;

ALTER TABLE ONLY "public"."colaborador_itens"
    ADD CONSTRAINT "chk_colaborador_itens_devolucao_apos_alocacao" CHECK ("data_devolucao" IS NULL OR "data_devolucao" >= "data_alocacao");

CREATE INDEX IF NOT EXISTS "idx_colaborador_itens_item_em_aberto" ON "public"."colaborador_itens" USING "btree" ("item_id") WHERE "data_devolucao" IS NULL;
