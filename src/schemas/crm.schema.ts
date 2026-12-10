import { z } from "zod";
import {
  LeadClienteStatus,
  LeadMotoboyStatus,
  LeadOrigem,
  MotivoDescarteMotoboy,
  MotivoPerdaCliente,
  MotoPropriedade,
  RaioEntrega,
  DiaSemana,
} from "../constants/crm.enum.js";

const textoOpcional = (max: number) =>
  z.preprocess(
    (valor) => (typeof valor === "string" && valor.trim() === "" ? undefined : valor),
    z.string().trim().max(max).optional()
  );

const listaComoTexto = (max: number) =>
  z.preprocess((valor) => (Array.isArray(valor) ? valor.join(",") : valor), textoOpcional(max));

const booleanoQuery = z.preprocess(
  (valor) => (valor === undefined || valor === "" ? undefined : valor === true || valor === "true"),
  z.boolean().optional()
);

const utmSchema = {
  utm_source: textoOpcional(255),
  utm_medium: textoOpcional(255),
  utm_campaign: textoOpcional(255),
  utm_content: textoOpcional(255),
  utm_term: textoOpcional(255),
  website: textoOpcional(255),
};

export const publicLeadMotoboySchema = z.object({
  name: z.string().trim().min(3).max(255),
  phone: z.string().trim().min(8).max(20),
  age: textoOpcional(3),
  city: textoOpcional(120),
  neighborhood: textoOpcional(120),
  bike_model: textoOpcional(120),
  bike_year: textoOpcional(4),
  cnh_status: textoOpcional(10),
  doc_status: textoOpcional(10),
  bike_ownership: textoOpcional(20),
  maintenance_status: textoOpcional(10),
  how_did_you_know: textoOpcional(60),
  ...utmSchema,
});

export const publicLeadClienteSchema = z.object({
  name: z.string().trim().min(3).max(255),
  company: z.string().trim().min(2).max(255),
  phone: z.string().trim().min(8).max(20),
  segment: textoOpcional(60),
  segments: textoOpcional(60),
  deliveries: textoOpcional(20),
  area: textoOpcional(255),
  address: textoOpcional(255),
  service_start: textoOpcional(5),
  service_end: textoOpcional(5),
  weekdays: listaComoTexto(60),
  delivery_radius: textoOpcional(10),
  has_couriers: textoOpcional(10),
  couriers_count: textoOpcional(4),
  last_order_time: textoOpcional(5),
  delivery_fee: textoOpcional(20),
  how_did_you_know: textoOpcional(60),
  observations: textoOpcional(5000),
  ...utmSchema,
});

const filtrosBase = {
  busca: textoOpcional(120),
  responsavel_id: z.string().uuid().optional(),
  origem: z.nativeEnum(LeadOrigem).optional(),
  data_inicio: z.string().date().optional(),
  data_fim: z.string().date().optional(),
  apenas_atrasados: booleanoQuery,
};

export const filtrosLeadMotoboySchema = z.object({
  ...filtrosBase,
  status: z.nativeEnum(LeadMotoboyStatus).optional(),
  cidade: textoOpcional(120),
  moto_propria: z.nativeEnum(MotoPropriedade).optional(),
  cnh_em_dia: booleanoQuery,
});

export const filtrosLeadClienteSchema = z.object({
  ...filtrosBase,
  status: z.nativeEnum(LeadClienteStatus).optional(),
  segmento: textoOpcional(60),
});

export const mudarStatusLeadMotoboySchema = z.object({
  status: z.nativeEnum(LeadMotoboyStatus),
  motivo: z.nativeEnum(MotivoDescarteMotoboy).optional(),
  texto: textoOpcional(5000),
});

export const mudarStatusLeadClienteSchema = z.object({
  status: z.nativeEnum(LeadClienteStatus),
  motivo: z.nativeEnum(MotivoPerdaCliente).optional(),
  texto: textoOpcional(5000),
});

const edicaoBase = {
  nome: z.string().trim().min(3).max(255).optional(),
  telefone: z.string().trim().min(8).max(20).optional(),
  responsavel_id: z.string().uuid().nullable().optional(),
  proximo_contato_em: z.string().datetime({ offset: true }).nullable().optional(),
};

export const editarLeadMotoboySchema = z.object({
  ...edicaoBase,
  idade: z.number().int().min(14).max(99).nullable().optional(),
  cidade: z.string().trim().max(120).nullable().optional(),
  bairro: z.string().trim().max(120).nullable().optional(),
  modelo_moto: z.string().trim().max(120).nullable().optional(),
  ano_moto: z.number().int().min(1950).max(2100).nullable().optional(),
  cnh_em_dia: z.boolean().nullable().optional(),
  doc_em_dia: z.boolean().nullable().optional(),
  manutencao_em_dia: z.boolean().nullable().optional(),
  moto_propria: z.nativeEnum(MotoPropriedade).nullable().optional(),
  como_soube: z.string().trim().max(60).nullable().optional(),
});

export const editarLeadClienteSchema = z.object({
  ...edicaoBase,
  empresa: z.string().trim().min(2).max(255).optional(),
  segmento: z.string().trim().max(60).nullable().optional(),
  entregas_dia: z.string().trim().max(20).nullable().optional(),
  area: z.string().trim().max(255).nullable().optional(),
  endereco: z.string().trim().max(255).nullable().optional(),
  horario_atendimento_inicio: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  horario_atendimento_fim: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  dias_semana: z.array(z.nativeEnum(DiaSemana)).nullable().optional(),
  raio_entrega: z.nativeEnum(RaioEntrega).nullable().optional(),
  tem_entregador: z.boolean().nullable().optional(),
  qtd_entregadores: z.number().int().min(0).max(999).nullable().optional(),
  horario_ultimo_pedido: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  taxa_entrega: z.number().min(0).max(99999).nullable().optional(),
  como_soube: z.string().trim().max(60).nullable().optional(),
  observacoes: z.string().trim().max(5000).nullable().optional(),
});

export const notaLeadSchema = z.object({
  texto: z.string().trim().min(1).max(5000),
});

export const leadIdParamSchema = z.object({
  id: z.string().uuid(),
});

export type PublicLeadMotoboyInput = z.infer<typeof publicLeadMotoboySchema>;
export type PublicLeadClienteInput = z.infer<typeof publicLeadClienteSchema>;
export type FiltrosLeadMotoboy = z.infer<typeof filtrosLeadMotoboySchema>;
export type FiltrosLeadCliente = z.infer<typeof filtrosLeadClienteSchema>;
export type MudarStatusLeadMotoboyInput = z.infer<typeof mudarStatusLeadMotoboySchema>;
export type MudarStatusLeadClienteInput = z.infer<typeof mudarStatusLeadClienteSchema>;
export type EditarLeadMotoboyInput = z.infer<typeof editarLeadMotoboySchema>;
export type EditarLeadClienteInput = z.infer<typeof editarLeadClienteSchema>;
