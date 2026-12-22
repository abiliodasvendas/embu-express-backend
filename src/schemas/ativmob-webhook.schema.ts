import { z } from "zod";

const textoOuNulo = (tamanhoMaximo: number) =>
  z
    .union([z.string(), z.number()])
    .transform(String)
    .pipe(z.string().max(tamanhoMaximo))
    .transform((valor) => valor || null)
    .nullable()
    .catch(null);

const numeroOuNulo = (faixaValida: z.ZodNumber) =>
  z
    .union([z.number(), z.string().trim().min(1).transform(Number)])
    .pipe(faixaValida)
    .nullable()
    .catch(null);

export const ativMobEventItemSchema = z.object({
  storeCNPJ: textoOuNulo(20),
  event_id: numeroOuNulo(z.number().int()),
  event_code: textoOuNulo(50),
  event_title: textoOuNulo(100),
  event_dth: textoOuNulo(50),
  order_number: textoOuNulo(100),
  invoice_number: textoOuNulo(100),
  agent_code: textoOuNulo(50),
  agent_name: textoOuNulo(255),
  lat: numeroOuNulo(z.number().min(-90).max(90)),
  lng: numeroOuNulo(z.number().min(-180).max(180)),
  codigo_roteiro: textoOuNulo(100),
  form: z.unknown().optional(),
});

export const ativMobEnvelopeSchema = z.object({
  events: z.array(z.unknown()),
});

export type AtivMobEventItem = z.infer<typeof ativMobEventItemSchema>;
