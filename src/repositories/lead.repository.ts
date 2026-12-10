import { supabaseAdmin } from "../config/supabase.js";
import { AppError } from "../errors/AppError.js";
import type { Tables, TablesInsert, TablesUpdate } from "../types/database.types.js";

export type LeadTabela = "leads_motoboys" | "leads_clientes";
export type LeadHistoricoTabela = "leads_motoboys_historico" | "leads_clientes_historico";

export type LeadHistoricoRow = Tables<"leads_motoboys_historico">;
export type NovoLeadHistoricoRow = Omit<TablesInsert<"leads_motoboys_historico">, "id" | "created_at">;

export interface UsuarioResumo {
  id: string;
  nome_completo: string;
}

export type LeadComResponsavel<T extends LeadTabela> = Tables<T> & {
  responsavel: UsuarioResumo | null;
};

export type LeadHistoricoComUsuario = LeadHistoricoRow & {
  usuario: UsuarioResumo | null;
};

export interface FiltrosConsultaLead {
  status?: string;
  busca?: string;
  camposBusca: string[];
  responsavel_id?: string;
  origem?: string;
  data_inicio?: string;
  data_fim?: string;
  apenas_atrasados?: boolean;
  igualdades?: Record<string, string | boolean | undefined>;
  contem?: Record<string, string | undefined>;
  contemEmAlguma?: { colunas: string[]; valor?: string };
}

const SELECT_LEAD = "*, responsavel:usuarios!responsavel_id(id, nome_completo)";
const SELECT_HISTORICO = "*, usuario:usuarios!usuario_id(id, nome_completo)";

export class LeadRepository<T extends LeadTabela> {
  constructor(
    private readonly tabela: T,
    private readonly tabelaHistorico: LeadHistoricoTabela
  ) {}

  async listar(filtros: FiltrosConsultaLead): Promise<LeadComResponsavel<T>[]> {
    let query = supabaseAdmin.from(this.tabela).select(SELECT_LEAD).order("created_at", { ascending: false });

    if (filtros.status) query = query.eq("status", filtros.status);
    if (filtros.responsavel_id) query = query.eq("responsavel_id", filtros.responsavel_id);
    if (filtros.origem) query = query.eq("origem", filtros.origem);
    if (filtros.data_inicio) query = query.gte("created_at", `${filtros.data_inicio}T00:00:00-03:00`);
    if (filtros.data_fim) query = query.lte("created_at", `${filtros.data_fim}T23:59:59-03:00`);
    if (filtros.apenas_atrasados) query = query.lt("proximo_contato_em", new Date().toISOString());

    for (const [coluna, valor] of Object.entries(filtros.igualdades ?? {})) {
      if (valor !== undefined) query = query.eq(coluna, valor);
    }
    for (const [coluna, valor] of Object.entries(filtros.contem ?? {})) {
      if (valor) query = query.ilike(coluna, `%${valor}%`);
    }
    const valorAlguma = filtros.contemEmAlguma?.valor?.replace(/[%,()]/g, " ").trim();
    if (filtros.contemEmAlguma && valorAlguma) {
      query = query.or(filtros.contemEmAlguma.colunas.map((coluna) => `${coluna}.ilike.%${valorAlguma}%`).join(","));
    }

    if (filtros.busca) {
      const termo = filtros.busca.replace(/[%,()]/g, " ").trim();
      const digitos = termo.replace(/\D/g, "");
      const condicoes = filtros.camposBusca.map((campo) => `${campo}.ilike.%${termo}%`);
      if (digitos.length >= 4) condicoes.push(`telefone_normalizado.ilike.%${digitos}%`);
      query = query.or(condicoes.join(","));
    }

    const { data, error } = await query;
    if (error) throw new AppError(`Erro ao listar leads: ${error.message}`, 500);
    return (data ?? []) as unknown as LeadComResponsavel<T>[];
  }

  async buscarPorId(id: string): Promise<LeadComResponsavel<T> | null> {
    const { data, error } = await supabaseAdmin.from(this.tabela).select(SELECT_LEAD).eq("id", id).maybeSingle();
    if (error) throw new AppError(`Erro ao buscar lead: ${error.message}`, 500);
    return (data as unknown as LeadComResponsavel<T>) ?? null;
  }

  async buscarAbertoPorTelefone(telefoneNormalizado: string, statusEncerrados: readonly string[]): Promise<Tables<T> | null> {
    const { data, error } = await supabaseAdmin
      .from(this.tabela)
      .select("*")
      .eq("telefone_normalizado", telefoneNormalizado)
      .not("status", "in", `(${statusEncerrados.join(",")})`)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new AppError(`Erro ao buscar lead por telefone: ${error.message}`, 500);
    return (data as unknown as Tables<T>) ?? null;
  }

  async existeEnvioRecente(telefoneNormalizado: string, desde: Date): Promise<boolean> {
    const { count, error } = await supabaseAdmin
      .from(this.tabela)
      .select("id", { count: "exact", head: true })
      .eq("telefone_normalizado", telefoneNormalizado)
      .gte("ultimo_envio_site_em", desde.toISOString());
    if (error) throw new AppError(`Erro ao verificar envio recente: ${error.message}`, 500);
    return (count ?? 0) > 0;
  }

  async criar(dados: TablesInsert<T>): Promise<Tables<T>> {
    const { data, error } = await supabaseAdmin.from(this.tabela).insert(dados).select("*").single();
    if (error || !data) throw new AppError(`Erro ao criar lead: ${error?.message}`, 500);
    return data as unknown as Tables<T>;
  }

  async atualizar(id: string, dados: TablesUpdate<T>): Promise<Tables<T>> {
    const { data, error } = await supabaseAdmin
      .from(this.tabela)
      .update({ ...dados, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select("*")
      .single();
    if (error || !data) throw new AppError(`Erro ao atualizar lead: ${error?.message}`, 500);
    return data as unknown as Tables<T>;
  }

  async contarPorStatus(): Promise<Record<string, number>> {
    const { data, error } = await supabaseAdmin.from(this.tabela).select("status");
    if (error) throw new AppError(`Erro ao contar leads: ${error.message}`, 500);
    return ((data ?? []) as { status: string }[]).reduce<Record<string, number>>((acc, { status }) => {
      acc[status] = (acc[status] ?? 0) + 1;
      return acc;
    }, {});
  }

  async listarHistorico(leadId: string): Promise<LeadHistoricoComUsuario[]> {
    const { data, error } = await supabaseAdmin
      .from(this.tabelaHistorico)
      .select(SELECT_HISTORICO)
      .eq("lead_id", leadId)
      .order("created_at", { ascending: false });
    if (error) throw new AppError(`Erro ao listar histórico do lead: ${error.message}`, 500);
    return (data ?? []) as unknown as LeadHistoricoComUsuario[];
  }

  async registrarHistorico(evento: NovoLeadHistoricoRow): Promise<void> {
    const { error } = await supabaseAdmin.from(this.tabelaHistorico).insert(evento);
    if (error) throw new AppError(`Erro ao registrar histórico do lead: ${error.message}`, 500);
  }

  async usuarioExiste(usuarioId: string): Promise<boolean> {
    const { count, error } = await supabaseAdmin
      .from("usuarios")
      .select("id", { count: "exact", head: true })
      .eq("id", usuarioId);
    if (error) throw new AppError(`Erro ao validar responsável: ${error.message}`, 500);
    return (count ?? 0) > 0;
  }
}

export const leadMotoboyRepository = new LeadRepository("leads_motoboys", "leads_motoboys_historico");
export const leadClienteRepository = new LeadRepository("leads_clientes", "leads_clientes_historico");
