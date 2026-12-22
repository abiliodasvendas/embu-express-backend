export enum AtivMobWebhookStatus {
  RECEIVED = "RECEIVED",
  PROCESSED = "PROCESSED",
  IGNORED = "IGNORED",
  ERROR = "ERROR",
}

export const ATIVMOB_ROUTES = {
  WEBHOOK: "/api/webhooks/ativmob",
} as const;

export const ATIVMOB_MENSAGENS = {
  FORMATO_NAO_RECONHECIDO: "Formato de evento não reconhecido",
  FALHA_AO_SALVAR: "Não foi possível salvar todos os eventos recebidos.",
} as const;

export const POSTGRES_REGISTRO_DUPLICADO = "23505";
