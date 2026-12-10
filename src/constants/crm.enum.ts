export enum LeadMotoboyStatus {
  NOVO = "NOVO",
  EM_CONTATO = "EM_CONTATO",
  ENTREVISTA_DOCUMENTOS = "ENTREVISTA_DOCUMENTOS",
  CONTRATADO = "CONTRATADO",
  BANCO_TALENTOS = "BANCO_TALENTOS",
  DESCARTADO = "DESCARTADO",
}

export enum LeadClienteStatus {
  NOVO = "NOVO",
  EM_CONTATO = "EM_CONTATO",
  PROPOSTA_ENVIADA = "PROPOSTA_ENVIADA",
  NEGOCIACAO = "NEGOCIACAO",
  FECHADO = "FECHADO",
  PERDIDO = "PERDIDO",
  ARQUIVADO = "ARQUIVADO",
}

export enum MotivoDescarteMotoboy {
  SEM_CNH = "SEM_CNH",
  MOTO_IRREGULAR = "MOTO_IRREGULAR",
  FORA_DA_REGIAO = "FORA_DA_REGIAO",
  NAO_RESPONDEU = "NAO_RESPONDEU",
  DESISTIU = "DESISTIU",
  OUTRO = "OUTRO",
}

export enum MotivoPerdaCliente {
  FORA_DE_PERFIL = "FORA_DE_PERFIL",
  PRECO = "PRECO",
  NAO_RESPONDEU = "NAO_RESPONDEU",
  JA_TEM_FORNECEDOR = "JA_TEM_FORNECEDOR",
  OUTRO = "OUTRO",
}

export enum MotoPropriedade {
  PROPRIA = "PROPRIA",
  ALUGADA = "ALUGADA",
}

export enum DiaSemana {
  SEG = "SEG",
  TER = "TER",
  QUA = "QUA",
  QUI = "QUI",
  SEX = "SEX",
  SAB = "SAB",
  DOM = "DOM",
}

export enum RaioEntrega {
  ATE_3 = "ATE_3",
  DE_3_A_5 = "DE_3_A_5",
  DE_5_A_10 = "DE_5_A_10",
  MAIS_10 = "MAIS_10",
}

export enum LeadOrigem {
  SITE = "SITE",
  IMPORTACAO = "IMPORTACAO",
  MANUAL = "MANUAL",
}

export enum LeadHistoricoTipo {
  CRIACAO = "CRIACAO",
  MUDANCA_STATUS = "MUDANCA_STATUS",
  NOTA = "NOTA",
  EDICAO = "EDICAO",
  NOVO_CADASTRO_SITE = "NOVO_CADASTRO_SITE",
}

export const LEAD_MOTOBOY_STATUS_ENCERRADOS: readonly LeadMotoboyStatus[] = [
  LeadMotoboyStatus.CONTRATADO,
  LeadMotoboyStatus.DESCARTADO,
];

export const LEAD_CLIENTE_STATUS_ENCERRADOS: readonly LeadClienteStatus[] = [
  LeadClienteStatus.FECHADO,
  LeadClienteStatus.PERDIDO,
  LeadClienteStatus.ARQUIVADO,
];

export const LEAD_MOTOBOY_STATUS_REATIVADOS_PELO_SITE: readonly LeadMotoboyStatus[] = [
  LeadMotoboyStatus.BANCO_TALENTOS,
];

export const LEAD_JANELA_REENVIO_MINUTOS = 2;

export const LEAD_FORM_RESPOSTA = {
  SIM: "sim",
  NAO: "não",
  NAO_SEM_ACENTO: "nao",
  PROPRIA: "própria",
  PROPRIA_SEM_ACENTO: "propria",
  ALUGADA: "alugada",
} as const;

export const PUBLIC_LEADS_ROUTES = {
  PREFIX: "/api/public/leads",
  MOTOBOYS: "/motoboys",
  CLIENTES: "/clientes",
} as const;

export const CRM_ROUTES = {
  MOTOBOYS: "/api/crm/motoboys",
  CLIENTES: "/api/crm/clientes",
} as const;
