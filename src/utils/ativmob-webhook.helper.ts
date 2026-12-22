import {
  ATIVMOB_MENSAGENS,
  AtivMobWebhookStatus,
} from "../constants/ativmob-webhook.enum.js";
import {
  ativMobEnvelopeSchema,
  AtivMobEventItem,
  ativMobEventItemSchema,
} from "../schemas/ativmob-webhook.schema.js";
import { Json, TablesInsert } from "../types/database.types.js";

const FUSO_BRASILIA = "-03:00";
const TERMINA_COM_FUSO = /(Z|[+-]\d{2}:?\d{2})$/i;
const CAMPOS_VAZIOS: AtivMobEventItem = ativMobEventItemSchema.parse({});

export function extrairEventosAtivMob(corpo: unknown): unknown[] {
  const envelope = ativMobEnvelopeSchema.safeParse(corpo);
  const eventos = envelope.success ? envelope.data.events : [corpo];
  return eventos.filter((evento) => evento !== null && evento !== undefined);
}

export function parseDataEventoAtivMob(data: string | null): string | null {
  if (!data) return null;

  const dataIso = data.trim().replace(" ", "T");
  const possuiHorario = dataIso.includes("T");
  const dataComFuso =
    possuiHorario && !TERMINA_COM_FUSO.test(dataIso) ? `${dataIso}${FUSO_BRASILIA}` : dataIso;

  const dataConvertida = new Date(dataComFuso);
  return isNaN(dataConvertida.getTime()) ? null : dataConvertida.toISOString();
}

export function montarRegistroAtivMob(
  eventoOriginal: unknown
): TablesInsert<"ativmob_webhook_events"> {
  const leitura = ativMobEventItemSchema.safeParse(eventoOriginal);
  const evento = leitura.success ? leitura.data : CAMPOS_VAZIOS;
  const reconhecido = evento.event_id !== null;

  return {
    store_cnpj: evento.storeCNPJ,
    event_id: evento.event_id,
    event_code: evento.event_code,
    event_title: evento.event_title,
    event_dth: parseDataEventoAtivMob(evento.event_dth),
    order_number: evento.order_number,
    invoice_number: evento.invoice_number,
    agent_code: evento.agent_code,
    agent_name: evento.agent_name,
    lat: evento.lat,
    lng: evento.lng,
    codigo_roteiro: evento.codigo_roteiro,
    form: (evento.form ?? []) as Json,
    raw_payload: eventoOriginal as Json,
    status: reconhecido ? AtivMobWebhookStatus.RECEIVED : AtivMobWebhookStatus.ERROR,
    error_message: reconhecido ? null : ATIVMOB_MENSAGENS.FORMATO_NAO_RECONHECIDO,
    updated_at: new Date().toISOString(),
  };
}
