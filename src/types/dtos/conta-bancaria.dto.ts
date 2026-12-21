import { IndicadoresCaixaDTO } from "./caixa.dto.js";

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

export interface ResumoCaixaContasDTO extends IndicadoresCaixaDTO {
  total_contas: number;
}
