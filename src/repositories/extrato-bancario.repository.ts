import { supabaseAdmin } from "../config/supabase.js";
import { STATUS_DESPESA } from "../constants/financeiro.enum.js";
import { buscarTodasAsLinhas } from "../utils/supabase-paginacao.helper.js";

export interface RecebimentoExtratoRow {
  conta_bancaria_id: string;
  id: string;
  data_recebimento: string;
  valor_alocado: number;
  observacao: string | null;
  created_at: string;
  fatura?: {
    id: string;
    numero_os: string | null;
    mes_competencia: number;
    ano_competencia: number;
    cliente?: { nome_fantasia?: string } | Array<{ nome_fantasia?: string }>;
    unidade?: { nome_unidade?: string } | Array<{ nome_unidade?: string }>;
  } | Array<{
    id: string;
    numero_os: string | null;
    mes_competencia: number;
    ano_competencia: number;
    cliente?: { nome_fantasia?: string } | Array<{ nome_fantasia?: string }>;
    unidade?: { nome_unidade?: string } | Array<{ nome_unidade?: string }>;
  }> | null;
}

export interface MovimentacaoAvulsaExtratoRow {
  conta_bancaria_id: string;
  transferencia_par_id: string | null;
  id: string;
  tipo_movimentacao: string;
  categoria: string;
  descricao: string;
  valor: number;
  data_movimentacao: string;
  created_at: string;
}

export interface DespesaPagaExtratoRow {
  conta_bancaria_id: string;
  id: string;
  categoria: string;
  descricao: string;
  valor_previsto: number;
  valor_pago: number | null;
  data_pagamento: string | null;
  data_vencimento: string;
  status: string;
  created_at: string;
}

export interface PagamentoConvenioExtratoRow {
  conta_bancaria_id: string;
  id: string;
  data_pagamento: string;
  valor_pago: number;
  observacao: string | null;
  created_at: string;
  fatura?: {
    id: string;
    mes_competencia: number;
    ano_competencia: number;
    convenio?: { nome?: string } | Array<{ nome?: string }>;
  } | Array<{
    id: string;
    mes_competencia: number;
    ano_competencia: number;
    convenio?: { nome?: string } | Array<{ nome?: string }>;
  }> | null;
}

export interface AdiantamentoExtratoRow {
  conta_bancaria_id: string;
  id: number;
  mes: number;
  ano: number;
  valor: number | null;
  data_pagamento: string | null;
  data_confirmacao: string | null;
  created_at: string | null;
  usuario?: { nome_completo?: string } | Array<{ nome_completo?: string }> | null;
}

export interface SalarioExtratoRow {
  conta_bancaria_id: string;
  id: number;
  mes: number;
  ano: number;
  saldo_final: number;
  data_pagamento: string | null;
  created_at: string | null;
  usuario?: { nome_completo?: string } | Array<{ nome_completo?: string }> | null;
}

export interface MovimentacoesContaExtrato {
  recebimentos: RecebimentoExtratoRow[];
  movAvulsas: MovimentacaoAvulsaExtratoRow[];
  despesasPagas: DespesaPagaExtratoRow[];
  pagamentosConvenios: PagamentoConvenioExtratoRow[];
  adiantamentos: AdiantamentoExtratoRow[];
  salarios: SalarioExtratoRow[];
}

export const extratoBancarioRepository = {
  async getMovimentacoesRealizadas(contaIds: string[]): Promise<MovimentacoesContaExtrato> {
    if (contaIds.length === 0) {
      return {
        recebimentos: [],
        movAvulsas: [],
        despesasPagas: [],
        pagamentosConvenios: [],
        adiantamentos: [],
        salarios: [],
      };
    }

    const [recebimentos, movAvulsas, despesasPagas, pagamentosConvenios, adiantamentos, salarios] =
      await Promise.all([
        buscarTodasAsLinhas<RecebimentoExtratoRow>((inicio, fim) =>
          supabaseAdmin
            .from("fatura_recebimentos")
            .select(
              "id, conta_bancaria_id, data_recebimento, valor_alocado, observacao, created_at, fatura:faturas_clientes(id, numero_os, mes_competencia, ano_competencia, cliente:clientes(nome_fantasia), unidade:unidades_cliente(nome_unidade))"
            )
            .in("conta_bancaria_id", contaIds)
            .order("id")
            .range(inicio, fim)
        ),
        buscarTodasAsLinhas<MovimentacaoAvulsaExtratoRow>((inicio, fim) =>
          supabaseAdmin
            .from("movimentacoes_avulsas")
            .select(
              "id, conta_bancaria_id, tipo_movimentacao, categoria, transferencia_par_id, descricao, valor, data_movimentacao, created_at"
            )
            .in("conta_bancaria_id", contaIds)
            .order("id")
            .range(inicio, fim)
        ),
        buscarTodasAsLinhas<DespesaPagaExtratoRow>((inicio, fim) =>
          supabaseAdmin
            .from("despesas_operacionais")
            .select(
              "id, conta_bancaria_id, categoria, descricao, valor_previsto, valor_pago, data_pagamento, data_vencimento, status, created_at"
            )
            .in("conta_bancaria_id", contaIds)
            .neq("status", STATUS_DESPESA.CANCELADO)
            .or(`status.eq.${STATUS_DESPESA.PAGO},valor_pago.gt.0`)
            .order("id")
            .range(inicio, fim)
        ),
        buscarTodasAsLinhas<PagamentoConvenioExtratoRow>((inicio, fim) =>
          supabaseAdmin
            .from("faturas_fornecedores_pagamentos")
            .select(
              "id, conta_bancaria_id, data_pagamento, valor_pago, observacao, created_at, fatura:faturas_fornecedores_convenios(id, mes_competencia, ano_competencia, convenio:convenios(nome))"
            )
            .in("conta_bancaria_id", contaIds)
            .order("id")
            .range(inicio, fim)
        ),
        buscarTodasAsLinhas<AdiantamentoExtratoRow>((inicio, fim) =>
          supabaseAdmin
            .from("confirmacoes_adiantamento")
            .select(
              "id, conta_bancaria_id, mes, ano, valor, data_pagamento, data_confirmacao, created_at, usuario:usuarios!confirmacoes_adiantamento_colaborador_id_fkey(nome_completo)"
            )
            .in("conta_bancaria_id", contaIds)
            .order("id")
            .range(inicio, fim)
        ),
        buscarTodasAsLinhas<SalarioExtratoRow>((inicio, fim) =>
          supabaseAdmin
            .from("fechamentos_financeiros")
            .select(
              "id, conta_bancaria_id, mes, ano, saldo_final, data_pagamento, created_at, usuario:usuarios!fk_fechamento_colaborador(nome_completo)"
            )
            .in("conta_bancaria_id", contaIds)
            .eq("pago", true)
            .order("id")
            .range(inicio, fim)
        ),
      ]);

    return { recebimentos, movAvulsas, despesasPagas, pagamentosConvenios, adiantamentos, salarios };
  },
};
