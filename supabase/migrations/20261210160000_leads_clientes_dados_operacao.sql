ALTER TABLE "public"."leads_clientes"
    ADD COLUMN IF NOT EXISTS "endereco" character varying(255),
    ADD COLUMN IF NOT EXISTS "horario_atendimento_inicio" time without time zone,
    ADD COLUMN IF NOT EXISTS "horario_atendimento_fim" time without time zone,
    ADD COLUMN IF NOT EXISTS "dias_semana" character varying(3)[],
    ADD COLUMN IF NOT EXISTS "raio_entrega" character varying(10),
    ADD COLUMN IF NOT EXISTS "tem_entregador" boolean,
    ADD COLUMN IF NOT EXISTS "qtd_entregadores" smallint,
    ADD COLUMN IF NOT EXISTS "horario_ultimo_pedido" time without time zone,
    ADD COLUMN IF NOT EXISTS "taxa_entrega" numeric(10,2),
    ADD COLUMN IF NOT EXISTS "como_soube" character varying(60);

ALTER TABLE "public"."leads_clientes" DROP CONSTRAINT IF EXISTS check_leads_clientes_raio_entrega;
ALTER TABLE "public"."leads_clientes" ADD CONSTRAINT check_leads_clientes_raio_entrega
    CHECK (raio_entrega IS NULL OR raio_entrega IN ('ATE_3', 'DE_3_A_5', 'DE_5_A_10', 'MAIS_10'));

ALTER TABLE "public"."leads_clientes" DROP CONSTRAINT IF EXISTS check_leads_clientes_dias_semana;
ALTER TABLE "public"."leads_clientes" ADD CONSTRAINT check_leads_clientes_dias_semana
    CHECK (dias_semana IS NULL OR dias_semana <@ ARRAY['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SAB', 'DOM']::character varying(3)[]);
