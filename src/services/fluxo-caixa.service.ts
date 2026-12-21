import { convenioAuditoriaRepository } from "../repositories/convenio-auditoria.repository.js";
import { configuracaoService } from "./configuracao.service.js";
import { caixaService } from "./caixa.service.js";
import { isDavidOuMotoEmbu } from "./convenio-regras.service.js";
import { CONFIG_CHAVE_FINANCEIRO, DIA_DESEMBOLSO_SALARIOS_PADRAO, DIA_DESEMBOLSO_VALES_PADRAO } from "../constants/financeiro.enum.js";
import { FluxoCaixaDTO } from "../types/dtos/fluxo-caixa.dto.js";
import { montarCurvaDiariaCaixa } from "../utils/fluxo-caixa-curva.helper.js";
import { arredondarMoeda, getPeriodoMensal } from "../utils/movimentacao-conta-bancaria.helper.js";
import { toLocalDateString } from "../utils/utils.js";

function resolverDiaConfigurado(valor: string | null | undefined, padrao: number, ultimoDiaMes: number): number {
  const dia = parseInt(valor || String(padrao), 10) || padrao;
  return Math.min(Math.max(dia, 1), ultimoDiaMes);
}

async function calcularSaldoRetidoConvenios(mes: number, ano: number, shareHolding: number): Promise<number> {
  const mesAnterior = mes === 1 ? 12 : mes - 1;
  const anoAnterior = mes === 1 ? ano - 1 : ano;
  const periodoAnterior = getPeriodoMensal(mesAnterior, anoAnterior);

  const lancamentos = await convenioAuditoriaRepository.listLancamentosGeraisPeriodo(
    periodoAnterior.dataInicio,
    periodoAnterior.dataFim
  );
  const totalRetido = lancamentos
    .filter((lancamento) => !isDavidOuMotoEmbu(lancamento) && lancamento.colaborador_id)
    .reduce((total, lancamento) => total + Number(lancamento.valor || 0), 0);

  return arredondarMoeda(totalRetido * shareHolding);
}

export const fluxoCaixaService = {
  async getFluxoCaixa(mes: number, ano: number, empresaId?: number): Promise<FluxoCaixaDTO> {
    const posicao = await caixaService.getPosicaoCaixa(mes, ano, empresaId);
    const resumo = caixaService.resumirPosicaoCaixa(posicao);
    const ultimoDiaMes = Number(posicao.periodo.dataFim.slice(8, 10));

    const [saldoRetidoConvenios, configSalarios, configVales] = await Promise.all([
      calcularSaldoRetidoConvenios(mes, ano, posicao.shareHolding),
      configuracaoService.getConfiguracao(CONFIG_CHAVE_FINANCEIRO.DIA_DESEMBOLSO_SALARIOS),
      configuracaoService.getConfiguracao(CONFIG_CHAVE_FINANCEIRO.DIA_DESEMBOLSO_VALES),
    ]);

    return {
      periodo: { mes, ano },
      empresa_id: empresaId || null,
      indicadores: caixaService.montarIndicadoresCaixa(resumo),
      saldo_retido_convenios: saldoRetidoConvenios,
      curva_diaria: montarCurvaDiariaCaixa(posicao, resumo.saldo_anterior, toLocalDateString()),
      config_dias: {
        dia_salarios: resolverDiaConfigurado(configSalarios?.valor, DIA_DESEMBOLSO_SALARIOS_PADRAO, ultimoDiaMes),
        dia_vales: resolverDiaConfigurado(configVales?.valor, DIA_DESEMBOLSO_VALES_PADRAO, ultimoDiaMes),
      },
    };
  },
};
