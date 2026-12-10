import {
  LEAD_CLIENTE_STATUS_ENCERRADOS,
  LeadClienteStatus,
  LeadOrigem,
} from "../constants/crm.enum.js";
import { leadClienteRepository } from "../repositories/lead.repository.js";
import { FiltrosLeadCliente, PublicLeadClienteInput } from "../schemas/crm.schema.js";
import type { TablesInsert } from "../types/database.types.js";
import { normalizarTelefone } from "../utils/lead.helper.js";
import { LeadCrmService, ResultadoRecebimentoSite } from "./lead-crm.service.js";

class LeadClienteService extends LeadCrmService<"leads_clientes"> {
  constructor() {
    super({
      repository: leadClienteRepository,
      statusEncerrados: LEAD_CLIENTE_STATUS_ENCERRADOS,
      statusComMotivo: LeadClienteStatus.PERDIDO,
      campoMotivo: "motivo_perda",
      statusReativadosPeloSite: [],
      statusInicial: LeadClienteStatus.NOVO,
    });
  }

  async listarComFiltros(filtros: FiltrosLeadCliente) {
    return this.listar({
      ...filtros,
      camposBusca: ["nome", "empresa", "area"],
      contem: { segmento: filtros.segmento },
    });
  }

  async receberFormularioSite(entrada: PublicLeadClienteInput): Promise<ResultadoRecebimentoSite> {
    if (entrada.website) return { lead_id: null, ignorado: true, novo: false };

    const dados: TablesInsert<"leads_clientes"> = {
      nome: entrada.name,
      empresa: entrada.company,
      telefone: entrada.phone,
      telefone_normalizado: normalizarTelefone(entrada.phone),
      segmento: entrada.segment ?? entrada.segments ?? null,
      entregas_dia: entrada.deliveries ?? null,
      area: entrada.area ?? null,
      observacoes: entrada.observations ?? null,
      origem: LeadOrigem.SITE,
      utm_source: entrada.utm_source ?? null,
      utm_medium: entrada.utm_medium ?? null,
      utm_campaign: entrada.utm_campaign ?? null,
      utm_content: entrada.utm_content ?? null,
      utm_term: entrada.utm_term ?? null,
    };
    return this.receberDoSite(dados, entrada.phone);
  }
}

export const leadClienteService = new LeadClienteService();
