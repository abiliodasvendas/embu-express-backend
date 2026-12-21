import { LANCAMENTO_TIPO } from "../constants/financeiro.enum.js";
import type { PosicaoCaixa } from "../services/caixa.service.js";
import { PontoFluxoDiaDTO } from "../types/dtos/fluxo-caixa.dto.js";
import { arredondarMoeda } from "./movimentacao-conta-bancaria.helper.js";

interface DiaFluxo {
  entradasRealizadas: number;
  saidasRealizadas: number;
  entradasPendentes: number;
  saidasPendentes: number;
  eventos: string[];
}

function limitarData(data: string, minimo: string, maximo: string): string {
  if (data < minimo) return minimo;
  if (data > maximo) return maximo;
  return data;
}

function criarDiasDoMes(dataInicio: string, dataFim: string): Map<string, DiaFluxo> {
  const dias = new Map<string, DiaFluxo>();
  const prefixo = dataInicio.slice(0, 8);
  const ultimoDia = Number(dataFim.slice(8, 10));

  for (let dia = 1; dia <= ultimoDia; dia++) {
    dias.set(`${prefixo}${String(dia).padStart(2, "0")}`, {
      entradasRealizadas: 0,
      saidasRealizadas: 0,
      entradasPendentes: 0,
      saidasPendentes: 0,
      eventos: [],
    });
  }
  return dias;
}

export function montarCurvaDiariaCaixa(
  posicao: PosicaoCaixa,
  saldoInicial: number,
  hoje: string
): PontoFluxoDiaDTO[] {
  const { dataInicio, dataFim } = posicao.periodo;
  const dias = criarDiasDoMes(dataInicio, dataFim);
  const dataDosAtrasados = limitarData(hoje, dataInicio, dataFim);

  for (const mov of posicao.movimentacoes) {
    const dia = dias.get(mov.data);
    if (!dia || mov.is_transferencia_interna) continue;
    if (mov.tipo === LANCAMENTO_TIPO.ENTRADA) dia.entradasRealizadas += mov.valor;
    else dia.saidasRealizadas += mov.valor;
  }

  for (const pendencia of posicao.pendencias) {
    const data = pendencia.data_vencimento < dataDosAtrasados ? dataDosAtrasados : pendencia.data_vencimento;
    const dia = dias.get(data);
    if (!dia) continue;
    if (pendencia.tipo === LANCAMENTO_TIPO.ENTRADA) dia.entradasPendentes += pendencia.valor;
    else dia.saidasPendentes += pendencia.valor;
    dia.eventos.push(pendencia.descricao);
  }

  let saldoRealizado = saldoInicial;
  let saldoProjetado = saldoInicial;

  return Array.from(dias.entries()).map(([data, dia]) => {
    const entradasProjetadas = dia.entradasRealizadas + dia.entradasPendentes;
    const saidasProjetadas = dia.saidasRealizadas + dia.saidasPendentes;
    saldoRealizado = arredondarMoeda(saldoRealizado + dia.entradasRealizadas - dia.saidasRealizadas);
    saldoProjetado = arredondarMoeda(saldoProjetado + entradasProjetadas - saidasProjetadas);

    return {
      dia: Number(data.slice(8, 10)),
      data,
      entradas_projetadas: arredondarMoeda(entradasProjetadas),
      entradas_realizadas: arredondarMoeda(dia.entradasRealizadas),
      saidas_projetadas: arredondarMoeda(saidasProjetadas),
      saidas_realizadas: arredondarMoeda(dia.saidasRealizadas),
      saldo_projetado_acumulado: saldoProjetado,
      saldo_realizado_acumulado: saldoRealizado,
      eventos: dia.eventos,
    };
  });
}
