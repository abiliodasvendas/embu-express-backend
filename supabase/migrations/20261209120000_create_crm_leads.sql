CREATE TABLE IF NOT EXISTS "public"."leads_motoboys" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "nome" character varying(255) NOT NULL,
    "telefone" character varying(20) NOT NULL,
    "telefone_normalizado" character varying(15) NOT NULL,
    "idade" smallint,
    "cidade" character varying(120),
    "bairro" character varying(120),
    "modelo_moto" character varying(120),
    "ano_moto" smallint,
    "cnh_em_dia" boolean,
    "doc_em_dia" boolean,
    "manutencao_em_dia" boolean,
    "moto_propria" character varying(20) CONSTRAINT check_leads_motoboys_moto_propria CHECK (moto_propria IN ('PROPRIA', 'ALUGADA')),
    "como_soube" character varying(60),
    "status" character varying(30) DEFAULT 'NOVO' NOT NULL CONSTRAINT check_leads_motoboys_status CHECK (status IN ('NOVO', 'EM_CONTATO', 'ENTREVISTA_DOCUMENTOS', 'APROVADO', 'CONTRATADO', 'DESCARTADO')),
    "motivo_descarte" character varying(30) CONSTRAINT check_leads_motoboys_motivo CHECK (motivo_descarte IN ('SEM_CNH', 'MOTO_IRREGULAR', 'FORA_DA_REGIAO', 'NAO_RESPONDEU', 'DESISTIU', 'OUTRO')),
    "proximo_contato_em" timestamp with time zone,
    "responsavel_id" uuid,
    "origem" character varying(20) DEFAULT 'SITE' NOT NULL CONSTRAINT check_leads_motoboys_origem CHECK (origem IN ('SITE', 'IMPORTACAO', 'MANUAL')),
    "utm_source" character varying(255),
    "utm_medium" character varying(255),
    "utm_campaign" character varying(255),
    "utm_content" character varying(255),
    "utm_term" character varying(255),
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT check_leads_motoboys_descarte_com_motivo CHECK (status <> 'DESCARTADO' OR motivo_descarte IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS "public"."leads_clientes" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "nome" character varying(255) NOT NULL,
    "empresa" character varying(255) NOT NULL,
    "telefone" character varying(20) NOT NULL,
    "telefone_normalizado" character varying(15) NOT NULL,
    "segmento" character varying(60),
    "entregas_dia" character varying(20),
    "area" character varying(255),
    "observacoes" text,
    "status" character varying(30) DEFAULT 'NOVO' NOT NULL CONSTRAINT check_leads_clientes_status CHECK (status IN ('NOVO', 'EM_CONTATO', 'PROPOSTA_ENVIADA', 'NEGOCIACAO', 'FECHADO', 'PERDIDO')),
    "motivo_perda" character varying(30) CONSTRAINT check_leads_clientes_motivo CHECK (motivo_perda IN ('FORA_DE_PERFIL', 'PRECO', 'NAO_RESPONDEU', 'JA_TEM_FORNECEDOR', 'OUTRO')),
    "proximo_contato_em" timestamp with time zone,
    "responsavel_id" uuid,
    "origem" character varying(20) DEFAULT 'SITE' NOT NULL CONSTRAINT check_leads_clientes_origem CHECK (origem IN ('SITE', 'IMPORTACAO', 'MANUAL')),
    "utm_source" character varying(255),
    "utm_medium" character varying(255),
    "utm_campaign" character varying(255),
    "utm_content" character varying(255),
    "utm_term" character varying(255),
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT check_leads_clientes_perda_com_motivo CHECK (status <> 'PERDIDO' OR motivo_perda IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS "public"."leads_motoboys_historico" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "lead_id" uuid NOT NULL,
    "tipo" character varying(30) NOT NULL CONSTRAINT check_leads_motoboys_historico_tipo CHECK (tipo IN ('CRIACAO', 'MUDANCA_STATUS', 'NOTA', 'EDICAO', 'NOVO_CADASTRO_SITE')),
    "status_anterior" character varying(30),
    "status_novo" character varying(30),
    "texto" text,
    "usuario_id" uuid,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."leads_clientes_historico" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "lead_id" uuid NOT NULL,
    "tipo" character varying(30) NOT NULL CONSTRAINT check_leads_clientes_historico_tipo CHECK (tipo IN ('CRIACAO', 'MUDANCA_STATUS', 'NOTA', 'EDICAO', 'NOVO_CADASTRO_SITE')),
    "status_anterior" character varying(30),
    "status_novo" character varying(30),
    "texto" text,
    "usuario_id" uuid,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);

ALTER TABLE ONLY "public"."leads_motoboys" ADD CONSTRAINT "fk_leads_motoboys_responsavel" FOREIGN KEY ("responsavel_id") REFERENCES "public"."usuarios"("id") ON DELETE SET NULL;
ALTER TABLE ONLY "public"."leads_clientes" ADD CONSTRAINT "fk_leads_clientes_responsavel" FOREIGN KEY ("responsavel_id") REFERENCES "public"."usuarios"("id") ON DELETE SET NULL;
ALTER TABLE ONLY "public"."leads_motoboys_historico" ADD CONSTRAINT "fk_leads_motoboys_historico_lead" FOREIGN KEY ("lead_id") REFERENCES "public"."leads_motoboys"("id") ON DELETE CASCADE;
ALTER TABLE ONLY "public"."leads_motoboys_historico" ADD CONSTRAINT "fk_leads_motoboys_historico_usuario" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE SET NULL;
ALTER TABLE ONLY "public"."leads_clientes_historico" ADD CONSTRAINT "fk_leads_clientes_historico_lead" FOREIGN KEY ("lead_id") REFERENCES "public"."leads_clientes"("id") ON DELETE CASCADE;
ALTER TABLE ONLY "public"."leads_clientes_historico" ADD CONSTRAINT "fk_leads_clientes_historico_usuario" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE SET NULL;

ALTER TABLE "public"."leads_motoboys" DISABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."leads_clientes" DISABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."leads_motoboys_historico" DISABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."leads_clientes_historico" DISABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS "idx_leads_motoboys_status" ON "public"."leads_motoboys" USING "btree" ("status");
CREATE INDEX IF NOT EXISTS "idx_leads_motoboys_telefone" ON "public"."leads_motoboys" USING "btree" ("telefone_normalizado");
CREATE INDEX IF NOT EXISTS "idx_leads_motoboys_created_at" ON "public"."leads_motoboys" USING "btree" ("created_at" DESC);
CREATE INDEX IF NOT EXISTS "idx_leads_motoboys_responsavel" ON "public"."leads_motoboys" USING "btree" ("responsavel_id");
CREATE INDEX IF NOT EXISTS "idx_leads_clientes_status" ON "public"."leads_clientes" USING "btree" ("status");
CREATE INDEX IF NOT EXISTS "idx_leads_clientes_telefone" ON "public"."leads_clientes" USING "btree" ("telefone_normalizado");
CREATE INDEX IF NOT EXISTS "idx_leads_clientes_created_at" ON "public"."leads_clientes" USING "btree" ("created_at" DESC);
CREATE INDEX IF NOT EXISTS "idx_leads_clientes_responsavel" ON "public"."leads_clientes" USING "btree" ("responsavel_id");
CREATE INDEX IF NOT EXISTS "idx_leads_motoboys_historico_lead" ON "public"."leads_motoboys_historico" USING "btree" ("lead_id", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "idx_leads_clientes_historico_lead" ON "public"."leads_clientes_historico" USING "btree" ("lead_id", "created_at" DESC);

GRANT ALL ON TABLE "public"."leads_motoboys" TO "service_role";
GRANT ALL ON TABLE "public"."leads_clientes" TO "service_role";
GRANT ALL ON TABLE "public"."leads_motoboys_historico" TO "service_role";
GRANT ALL ON TABLE "public"."leads_clientes_historico" TO "service_role";

INSERT INTO "public"."permissoes" ("nome_interno", "modulo", "descricao") VALUES
('crm_motoboys:ver', 'CRM', 'Visualizar o funil e os leads de motoboys'),
('crm_motoboys:editar', 'CRM', 'Mover, editar e anotar leads de motoboys'),
('crm_clientes:ver', 'CRM', 'Visualizar o funil e os leads de clientes'),
('crm_clientes:editar', 'CRM', 'Mover, editar e anotar leads de clientes')
ON CONFLICT (nome_interno) DO UPDATE SET
    modulo = EXCLUDED.modulo,
    descricao = EXCLUDED.descricao;

INSERT INTO "public"."perfil_permissoes" ("perfil_id", "permissao_id")
SELECT p.id, perm.id
FROM "public"."perfis" p
CROSS JOIN "public"."permissoes" perm
WHERE p.nome IN ('super_admin', 'ceo')
  AND perm.nome_interno IN ('crm_motoboys:ver', 'crm_motoboys:editar', 'crm_clientes:ver', 'crm_clientes:editar')
ON CONFLICT DO NOTHING;

SELECT setval('public.permissoes_id_seq', (SELECT MAX(id) FROM public.permissoes));
