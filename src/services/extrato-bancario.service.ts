import { contaBancariaRepository } from "../repositories/conta-bancaria.repository.js";
import { extratoBancarioRepository } from "../repositories/extrato-bancario.repository.js";
import { categoriaFinanceiraRepository } from "../repositories/categoria-financeira.repository.js";
import { AppError } from "../errors/AppError.js";
import {
  LANCAMENTO_TIPO,
  LancamentoTipo,
  OrigemExtratoBancarioType,
} from "../constants/financeiro.enum.js";
import { ContaBancaria } from "../types/database.js";
import {
  arredondarMoeda,
  getPeriodoMensal,
  montarMovimentacoesContaBancaria,
  resumirMovimentacoesPeriodo,
} from "../utils/movimentacao-conta-bancaria.helper.js";

export type OrigemExtratoBancario = OrigemExtratoBancarioType;

export interface ExtratoBancarioItem {
  id: string;
  data: string;
  tipo: LancamentoTipo;
  origem: OrigemExtratoBancario;
  origem_label: string;
  descricao: string;
  valor: number;
  saldo_apos: number;
  movimentacao_avulsa_id?: string | null;
}

export interface ExtratoBancarioResumo {
  saldo_anterior: number;
  total_entradas: number;
  total_saidas: number;
  resultado_periodo: number;
  saldo_final: number;
}

export interface ExtratoBancarioResponse {
  conta: ContaBancaria;
  periodo: { mes: number; ano: number };
  resumo: ExtratoBancarioResumo;
  itens: ExtratoBancarioItem[];
}

export const extratoBancarioService = {
  async getExtratoConta(
    contaId: string,
    mes: number,
    ano: number
  ): Promise<ExtratoBancarioResponse> {
    const conta = await contaBancariaRepository.getById(contaId);
    if (!conta) {
      throw new AppError("Conta bancária não encontrada", 404);
    }

    const periodo = getPeriodoMensal(mes, ano);
    const [dados, categoriasFinanceiras] = await Promise.all([
      extratoBancarioRepository.getMovimentacoesRealizadas([contaId]),
      categoriaFinanceiraRepository.findAll(),
    ]);
    const categoriasNomeMap = new Map(categoriasFinanceiras.map((c) => [c.codigo, c.nome]));

    const movimentacoes = montarMovimentacoesContaBancaria(dados, categoriasNomeMap, periodo.dataInicio);
    const resumo = resumirMovimentacoesPeriodo(movimentacoes, periodo);

    let saldoCorrente = resumo.saldo_anterior;
    const itens: ExtratoBancarioItem[] = resumo.movimentacoes_periodo.map((mov) => {
      saldoCorrente = arredondarMoeda(
        saldoCorrente + (mov.tipo === LANCAMENTO_TIPO.ENTRADA ? mov.valor : -mov.valor)
      );

      return {
        id: mov.id,
        data: mov.data,
        tipo: mov.tipo,
        origem: mov.origem,
        origem_label: mov.origem_label,
        descricao: mov.descricao,
        valor: mov.valor,
        saldo_apos: saldoCorrente,
        movimentacao_avulsa_id: mov.movimentacao_avulsa_id,
      };
    });

    return {
      conta,
      periodo: { mes, ano },
      resumo: {
        saldo_anterior: resumo.saldo_anterior,
        total_entradas: resumo.total_entradas,
        total_saidas: resumo.total_saidas,
        resultado_periodo: resumo.resultado_periodo,
        saldo_final: resumo.saldo_final,
      },
      itens,
    };
  },
};
