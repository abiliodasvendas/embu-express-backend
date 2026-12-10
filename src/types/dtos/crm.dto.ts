import {
  LeadComResponsavel,
  LeadHistoricoComUsuario,
  LeadTabela,
} from "../../repositories/lead.repository.js";
import { LeadDetalhado, ResultadoRecebimentoSite } from "../../services/lead-crm.service.js";

export type LeadDTO<T extends LeadTabela> = LeadComResponsavel<T>;
export type LeadMotoboyDTO = LeadDTO<"leads_motoboys">;
export type LeadClienteDTO = LeadDTO<"leads_clientes">;
export type LeadHistoricoDTO = LeadHistoricoComUsuario;

export interface LeadDetalheDTO<T extends LeadTabela> {
  lead: LeadDTO<T>;
  historico: LeadHistoricoDTO[];
}

export interface LeadResumoDTO {
  por_status: Record<string, number>;
  total: number;
}

export interface PublicLeadRespostaDTO {
  status: "success";
}

export function toLeadDetalheDTO<T extends LeadTabela>(detalhe: LeadDetalhado<T>): LeadDetalheDTO<T> {
  return { lead: detalhe.lead, historico: detalhe.historico };
}

export function toLeadResumoDTO(porStatus: Record<string, number>): LeadResumoDTO {
  return {
    por_status: porStatus,
    total: Object.values(porStatus).reduce((soma, quantidade) => soma + quantidade, 0),
  };
}

export function toPublicLeadRespostaDTO(_resultado: ResultadoRecebimentoSite): PublicLeadRespostaDTO {
  return { status: "success" };
}
