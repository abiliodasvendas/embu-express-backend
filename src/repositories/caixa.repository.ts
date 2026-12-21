import { supabaseAdmin } from "../config/supabase.js";
import {
  STATUS_DESPESA,
  STATUS_FATURA,
  STATUS_FATURA_CONVENIO,
} from "../constants/financeiro.enum.js";
import { buscarTodasAsLinhas } from "../utils/supabase-paginacao.helper.js";

export interface FaturaClienteEmAbertoRow {
  id: string;
  empresa_id: number | null;
  valor_faturado: number;
  valor_pago: number | null;
  data_vencimento: string;
  cliente?: { nome_fantasia?: string } | Array<{ nome_fantasia?: string }> | null;
  unidade?:
    | { nome_unidade?: string; conta_bancaria_padrao_id?: string | null }
    | Array<{ nome_unidade?: string; conta_bancaria_padrao_id?: string | null }>
    | null;
}

export interface DespesaEmAbertoRow {
  id: string;
  empresa_id: number | null;
  conta_bancaria_id: string | null;
  descricao: string;
  valor_previsto: number;
  valor_pago: number | null;
  data_vencimento: string;
}

export interface FaturaConvenioEmAbertoRow {
  id: string;
  empresa_id: number | null;
  conta_bancaria_id: string | null;
  valor_total_fatura: number;
  valor_pago: number | null;
  data_vencimento: string;
  convenio?: { nome?: string } | Array<{ nome?: string }> | null;
}

export interface PendenciasEmAberto {
  faturasClientes: FaturaClienteEmAbertoRow[];
  despesas: DespesaEmAbertoRow[];
  faturasConvenios: FaturaConvenioEmAbertoRow[];
}

export const caixaRepository = {
  async listPendenciasComVencimentoAte(dataLimite: string): Promise<PendenciasEmAberto> {
    const [faturasClientes, despesas, faturasConvenios] = await Promise.all([
      buscarTodasAsLinhas<FaturaClienteEmAbertoRow>((inicio, fim) =>
        supabaseAdmin
          .from("faturas_clientes")
          .select(
            "id, empresa_id, valor_faturado, valor_pago, data_vencimento, cliente:clientes(nome_fantasia), unidade:unidades_cliente(nome_unidade, conta_bancaria_padrao_id)"
          )
          .in("status", [STATUS_FATURA.PENDENTE, STATUS_FATURA.PAGO_PARCIAL])
          .lte("data_vencimento", dataLimite)
          .order("id")
          .range(inicio, fim)
      ),
      buscarTodasAsLinhas<DespesaEmAbertoRow>((inicio, fim) =>
        supabaseAdmin
          .from("despesas_operacionais")
          .select("id, empresa_id, conta_bancaria_id, descricao, valor_previsto, valor_pago, data_vencimento")
          .not("status", "in", `(${STATUS_DESPESA.PAGO},${STATUS_DESPESA.CANCELADO})`)
          .lte("data_vencimento", dataLimite)
          .order("id")
          .range(inicio, fim)
      ),
      buscarTodasAsLinhas<FaturaConvenioEmAbertoRow>((inicio, fim) =>
        supabaseAdmin
          .from("faturas_fornecedores_convenios")
          .select(
            "id, empresa_id, conta_bancaria_id, valor_total_fatura, valor_pago, data_vencimento, convenio:convenios(nome)"
          )
          .not("status", "in", `(${STATUS_FATURA_CONVENIO.PAGA},${STATUS_FATURA_CONVENIO.CANCELADA})`)
          .lte("data_vencimento", dataLimite)
          .order("id")
          .range(inicio, fim)
      ),
    ]);

    return { faturasClientes, despesas, faturasConvenios };
  },
};
