import { messages } from "../constants/messages.js";
import { LEAD_JANELA_REENVIO_MINUTOS, LeadHistoricoTipo } from "../constants/crm.enum.js";
import { AppError } from "../errors/AppError.js";
import {
  FiltrosConsultaLead,
  LeadComResponsavel,
  LeadHistoricoComUsuario,
  LeadRepository,
  LeadTabela,
} from "../repositories/lead.repository.js";
import type { Tables, TablesInsert, TablesUpdate } from "../types/database.types.js";
import { descreverEdicaoLead, normalizarTelefone } from "../utils/lead.helper.js";

export interface LeadCrmConfig<T extends LeadTabela> {
  repository: LeadRepository<T>;
  statusEncerrados: readonly string[];
  statusComMotivo: string;
  campoMotivo: "motivo_descarte" | "motivo_perda";
  statusReativadosPeloSite: readonly string[];
  statusInicial: string;
}

export interface ResultadoRecebimentoSite {
  lead_id: string | null;
  ignorado: boolean;
  novo: boolean;
}

export interface MudancaStatusInput {
  status: string;
  motivo?: string;
  texto?: string;
}

export interface EdicaoLeadInput {
  telefone?: string;
  responsavel_id?: string | null;
}

export interface LeadDetalhado<T extends LeadTabela> {
  lead: LeadComResponsavel<T>;
  historico: LeadHistoricoComUsuario[];
}

export class LeadCrmService<T extends LeadTabela> {
  constructor(private readonly config: LeadCrmConfig<T>) {}

  async listar(filtros: FiltrosConsultaLead): Promise<LeadComResponsavel<T>[]> {
    return this.config.repository.listar(filtros);
  }

  async detalhar(id: string): Promise<LeadDetalhado<T>> {
    const lead = await this.obterLead(id);
    const historico = await this.config.repository.listarHistorico(id);
    return { lead, historico };
  }

  async resumo(): Promise<Record<string, number>> {
    return this.config.repository.contarPorStatus();
  }

  async receberDoSite(dados: TablesInsert<T>, telefone: string): Promise<ResultadoRecebimentoSite> {
    const { repository, statusEncerrados, statusReativadosPeloSite, statusInicial } = this.config;
    const telefoneNormalizado = normalizarTelefone(telefone);
    const agora = new Date().toISOString();
    const limiteReenvio = new Date(Date.now() - LEAD_JANELA_REENVIO_MINUTOS * 60_000);

    if (await repository.existeEnvioRecente(telefoneNormalizado, limiteReenvio)) {
      return { lead_id: null, ignorado: true, novo: false };
    }

    const existente = await repository.buscarAbertoPorTelefone(telefoneNormalizado, statusEncerrados);
    if (existente) {
      const reativar = statusReativadosPeloSite.includes(existente.status);
      await repository.atualizar(existente.id, {
        ...dados,
        ultimo_envio_site_em: agora,
        ...(reativar ? { status: statusInicial } : {}),
      } as TablesUpdate<T>);
      await repository.registrarHistorico({
        lead_id: existente.id,
        tipo: LeadHistoricoTipo.NOVO_CADASTRO_SITE,
        texto: messages.crm.historico.novoCadastroSite,
        ...(reativar ? { status_anterior: existente.status, status_novo: statusInicial } : {}),
      });
      return { lead_id: existente.id, ignorado: false, novo: false };
    }

    const criado = await repository.criar({ ...dados, telefone_normalizado: telefoneNormalizado, ultimo_envio_site_em: agora });
    await repository.registrarHistorico({
      lead_id: criado.id,
      tipo: LeadHistoricoTipo.CRIACAO,
      status_novo: criado.status,
    });
    return { lead_id: criado.id, ignorado: false, novo: true };
  }

  async mudarStatus(id: string, entrada: MudancaStatusInput, usuarioId: string): Promise<Tables<T>> {
    const { repository, statusComMotivo, campoMotivo } = this.config;
    const lead = await this.obterLead(id);

    if (entrada.status === statusComMotivo && !entrada.motivo) {
      throw new AppError(messages.crm.erro.motivoObrigatorio, 400);
    }

    if (lead.status === entrada.status) return lead;

    const motivo = entrada.status === statusComMotivo ? entrada.motivo ?? null : null;
    const atualizado = await repository.atualizar(id, {
      status: entrada.status,
      [campoMotivo]: motivo,
    } as TablesUpdate<T>);

    await repository.registrarHistorico({
      lead_id: id,
      tipo: LeadHistoricoTipo.MUDANCA_STATUS,
      status_anterior: lead.status,
      status_novo: entrada.status,
      texto: [motivo, entrada.texto].filter(Boolean).join(" — ") || null,
      usuario_id: usuarioId,
    });
    return atualizado;
  }

  async editar(id: string, dados: TablesUpdate<T> & EdicaoLeadInput, usuarioId: string): Promise<Tables<T>> {
    const { repository } = this.config;
    await this.obterLead(id);

    if (dados.responsavel_id && !(await repository.usuarioExiste(dados.responsavel_id))) {
      throw new AppError(messages.crm.erro.responsavelNaoEncontrado, 400);
    }

    const alteracoes: TablesUpdate<T> = dados.telefone
      ? { ...dados, telefone_normalizado: normalizarTelefone(dados.telefone) }
      : dados;

    const atualizado = await repository.atualizar(id, alteracoes);
    const nomeResponsavel = dados.responsavel_id ? (await this.obterLead(id)).responsavel?.nome_completo : null;
    await repository.registrarHistorico({
      lead_id: id,
      tipo: LeadHistoricoTipo.EDICAO,
      texto: descreverEdicaoLead(dados as Record<string, unknown>, nomeResponsavel),
      usuario_id: usuarioId,
    });
    return atualizado;
  }

  async adicionarNota(id: string, texto: string, usuarioId: string): Promise<void> {
    await this.obterLead(id);
    await this.config.repository.registrarHistorico({
      lead_id: id,
      tipo: LeadHistoricoTipo.NOTA,
      texto,
      usuario_id: usuarioId,
    });
  }

  private async obterLead(id: string): Promise<LeadComResponsavel<T>> {
    const lead = await this.config.repository.buscarPorId(id);
    if (!lead) throw new AppError(messages.crm.erro.leadNaoEncontrado, 404);
    return lead;
  }
}
