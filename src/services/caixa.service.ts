import { contaBancariaRepository } from "../repositories/conta-bancaria.repository.js";
import { extratoBancarioRepository } from "../repositories/extrato-bancario.repository.js";
import { caixaRepository } from "../repositories/caixa.repository.js";
import { faturamentoService } from "./faturamento.service.js";
import { despesaService } from "./despesa.service.js";
import { folhaContasPagarService } from "./folha-contas-pagar.service.js";
import { calcularShareHolding } from "../utils/rateio-corporativo.helper.js";
import { ContaBancaria } from "../types/database.js";
import {
  MovimentacaoContaBancaria,
  PeriodoMensal,
  ResumoMovimentacoesPeriodo,
  arredondarMoeda,
  getPeriodoMensal,
  montarMovimentacoesContaBancaria,
  resumirMovimentacoesPeriodo,
} from "../utils/movimentacao-conta-bancaria.helper.js";
import {
  PendenciaCaixa,
  TotaisPendencias,
  filtrarPendenciasPorEmpresa,
  montarPendenciasCaixa,
  totalizarPendencias,
  vincularPendenciasAsContas,
} from "../utils/pendencia-caixa.helper.js";
import { IndicadoresCaixaDTO } from "../types/dtos/caixa.dto.js";

export interface PosicaoCaixa {
  periodo: PeriodoMensal;
  contas: ContaBancaria[];
  movimentacoes: MovimentacaoContaBancaria[];
  pendencias: PendenciaCaixa[];
  shareHolding: number;
}

export interface ResumoCaixa extends ResumoMovimentacoesPeriodo, TotaisPendencias {
  saldo_previsto_fim_mes: number;
}

function getMesAnterior(mes: number, ano: number): { mes: number; ano: number } {
  return mes === 1 ? { mes: 12, ano: ano - 1 } : { mes: mes - 1, ano };
}

export const caixaService = {
  async getPosicaoCaixa(mes: number, ano: number, empresaId?: number): Promise<PosicaoCaixa> {
    const periodo = getPeriodoMensal(mes, ano);
    const mesAnterior = getMesAnterior(mes, ano);
    const contas = await contaBancariaRepository.list(empresaId);

    const [
      dadosRealizados,
      emAberto,
      faturasMesAnterior,
      faturasMes,
      despesasMes,
      itensColaboradores,
      { shareEmpresa },
    ] = await Promise.all([
      extratoBancarioRepository.getMovimentacoesRealizadas(contas.map((conta) => conta.id)),
      caixaRepository.listPendenciasComVencimentoAte(periodo.dataFim),
      faturamentoService.listFaturas({ mes: mesAnterior.mes, ano: mesAnterior.ano }),
      faturamentoService.listFaturas({ mes, ano }),
      despesaService.list({ mes, ano }),
      folhaContasPagarService.listarItensColaboradoresParaContasPagar(mes, ano, empresaId),
      empresaId ? calcularShareHolding(empresaId, mes, ano) : Promise.resolve({ shareEmpresa: 1 }),
    ]);

    const pendencias = montarPendenciasCaixa(
      {
        emAberto,
        faturasPrevistas: [...faturasMesAnterior, ...faturasMes].filter((fatura) => fatura.is_previsao),
        despesasPrevistas: despesasMes.filter((despesa) => despesa.is_previsao),
        itensColaboradores,
      },
      periodo.dataFim
    );

    return {
      periodo,
      contas,
      movimentacoes: montarMovimentacoesContaBancaria(dadosRealizados, new Map(), periodo.dataInicio),
      pendencias: vincularPendenciasAsContas(
        filtrarPendenciasPorEmpresa(pendencias, empresaId, shareEmpresa),
        contas
      ),
      shareHolding: shareEmpresa,
    };
  },

  montarIndicadoresCaixa(resumo: ResumoCaixa): IndicadoresCaixaDTO {
    const entrouNoMes = arredondarMoeda(resumo.total_entradas - resumo.total_transferencias_entrada);
    const saiuNoMes = arredondarMoeda(resumo.total_saidas - resumo.total_transferencias_saida);

    return {
      saldo_inicio_mes: resumo.saldo_anterior,
      saldo_atual: resumo.saldo_final,
      entrou_no_mes: entrouNoMes,
      saiu_no_mes: saiuNoMes,
      resultado_do_mes: arredondarMoeda(entrouNoMes - saiuNoMes),
      falta_receber: resumo.falta_receber,
      falta_pagar: resumo.falta_pagar,
      saldo_previsto_fim_mes: resumo.saldo_previsto_fim_mes,
    };
  },

  resumirPosicaoCaixa(posicao: PosicaoCaixa, contaId?: string): ResumoCaixa {
    const pertenceAoEscopo = (contaBancariaId: string | null) => !contaId || contaBancariaId === contaId;

    const realizado = resumirMovimentacoesPeriodo(
      posicao.movimentacoes.filter((mov) => pertenceAoEscopo(mov.conta_bancaria_id)),
      posicao.periodo
    );
    const pendente = totalizarPendencias(
      posicao.pendencias.filter((pendencia) => pertenceAoEscopo(pendencia.conta_bancaria_id))
    );

    return {
      ...realizado,
      ...pendente,
      saldo_previsto_fim_mes: arredondarMoeda(realizado.saldo_final + pendente.falta_receber - pendente.falta_pagar),
    };
  },
};
