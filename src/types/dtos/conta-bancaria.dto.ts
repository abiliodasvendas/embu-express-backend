import { ContaBancaria } from "../database.js";

export interface ContaBancariaComSaldoDTO extends ContaBancaria {
  saldo_atual: number;
  saldo_projetado: number;
  total_entradas_realizadas: number;
  total_saidas_realizadas: number;
  total_entradas_previstas: number;
  total_saidas_previstas: number;
  total_transferencias_entrada: number;
  total_transferencias_saida: number;
  total_transacoes: number;
}

export interface ResumoCaixaContasDTO {
  total_contas: number;
  saldo_inicio_mes: number;
  saldo_atual: number;
  entrou_no_mes: number;
  saiu_no_mes: number;
  falta_receber: number;
  falta_pagar: number;
  saldo_previsto_fim_mes: number;
}
