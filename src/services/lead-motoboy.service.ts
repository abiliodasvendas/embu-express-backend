import {
  LEAD_MOTOBOY_STATUS_ENCERRADOS,
  LEAD_MOTOBOY_STATUS_REATIVADOS_PELO_SITE,
  LeadMotoboyStatus,
  LeadOrigem,
} from "../constants/crm.enum.js";
import { leadMotoboyRepository } from "../repositories/lead.repository.js";
import { FiltrosLeadMotoboy, PublicLeadMotoboyInput } from "../schemas/crm.schema.js";
import type { Tables, TablesInsert, TablesUpdate } from "../types/database.types.js";
import { inteiroOuNulo, normalizarTelefone, normalizarTexto, propriedadeMoto, respostaSimNao } from "../utils/lead.helper.js";
import { LeadCrmService, ResultadoRecebimentoSite } from "./lead-crm.service.js";

class LeadMotoboyService extends LeadCrmService<"leads_motoboys"> {
  constructor() {
    super({
      repository: leadMotoboyRepository,
      statusEncerrados: LEAD_MOTOBOY_STATUS_ENCERRADOS,
      statusComMotivo: LeadMotoboyStatus.DESCARTADO,
      campoMotivo: "motivo_descarte",
      statusReativadosPeloSite: LEAD_MOTOBOY_STATUS_REATIVADOS_PELO_SITE,
      statusInicial: LeadMotoboyStatus.NOVO,
    });
  }

  async listarComFiltros(filtros: FiltrosLeadMotoboy) {
    return this.listar({
      ...filtros,
      camposBusca: ["nome", "cidade", "bairro"],
      igualdades: { moto_propria: filtros.moto_propria, cnh_em_dia: filtros.cnh_em_dia },
      contemEmAlguma: {
        colunas: ["cidade_normalizada", "bairro_normalizada"],
        valor: filtros.cidade ? normalizarTexto(filtros.cidade) : undefined,
      },
    });
  }

  async editar(id: string, dados: TablesUpdate<"leads_motoboys">, usuarioId: string): Promise<Tables<"leads_motoboys">> {
    const alteracoes = {
      ...dados,
      ...(dados.cidade !== undefined && { cidade_normalizada: dados.cidade ? normalizarTexto(dados.cidade) : null }),
      ...(dados.bairro !== undefined && { bairro_normalizada: dados.bairro ? normalizarTexto(dados.bairro) : null }),
    };
    return super.editar(id, alteracoes, usuarioId);
  }

  async receberFormularioSite(entrada: PublicLeadMotoboyInput): Promise<ResultadoRecebimentoSite> {
    if (entrada.website) return { lead_id: null, ignorado: true, novo: false };

    const dados: TablesInsert<"leads_motoboys"> = {
      nome: entrada.name,
      telefone: entrada.phone,
      telefone_normalizado: normalizarTelefone(entrada.phone),
      idade: inteiroOuNulo(entrada.age),
      cidade: entrada.city ?? null,
      cidade_normalizada: entrada.city ? normalizarTexto(entrada.city) : null,
      bairro: entrada.neighborhood ?? null,
      bairro_normalizada: entrada.neighborhood ? normalizarTexto(entrada.neighborhood) : null,
      modelo_moto: entrada.bike_model ?? null,
      ano_moto: inteiroOuNulo(entrada.bike_year),
      cnh_em_dia: respostaSimNao(entrada.cnh_status),
      doc_em_dia: respostaSimNao(entrada.doc_status),
      manutencao_em_dia: respostaSimNao(entrada.maintenance_status),
      moto_propria: propriedadeMoto(entrada.bike_ownership),
      como_soube: entrada.how_did_you_know ?? null,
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

export const leadMotoboyService = new LeadMotoboyService();
