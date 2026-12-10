import {
  LEAD_CLIENTE_STATUS_ENCERRADOS,
  LeadClienteStatus,
  LeadOrigem,
} from "../constants/crm.enum.js";
import { leadClienteRepository } from "../repositories/lead.repository.js";
import { FiltrosLeadCliente, PublicLeadClienteInput } from "../schemas/crm.schema.js";
import type { TablesInsert } from "../types/database.types.js";
import {
  diasSemanaOuNulo,
  horarioOuNulo,
  inteiroOuNulo,
  normalizarTelefone,
  raioEntregaOuNulo,
  respostaSimNao,
  valorMonetarioOuNulo,
} from "../utils/lead.helper.js";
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
      camposBusca: ["nome", "empresa", "area", "endereco"],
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
      endereco: entrada.address ?? null,
      horario_atendimento_inicio: horarioOuNulo(entrada.service_start),
      horario_atendimento_fim: horarioOuNulo(entrada.service_end),
      dias_semana: diasSemanaOuNulo(entrada.weekdays),
      raio_entrega: raioEntregaOuNulo(entrada.delivery_radius),
      tem_entregador: respostaSimNao(entrada.has_couriers),
      qtd_entregadores: inteiroOuNulo(entrada.couriers_count),
      horario_ultimo_pedido: horarioOuNulo(entrada.last_order_time),
      taxa_entrega: valorMonetarioOuNulo(entrada.delivery_fee),
      como_soube: entrada.how_did_you_know ?? null,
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
