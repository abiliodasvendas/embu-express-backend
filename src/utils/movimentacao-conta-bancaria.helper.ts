import {
  CATEGORIA_MOVIMENTACAO_AVULSA,
  LANCAMENTO_TIPO,
  LancamentoTipo,
  ORIGEM_EXTRATO_BANCARIO,
  OrigemExtratoBancarioType,
  STATUS_DESPESA,
  TIPO_MOVIMENTACAO_AVULSA,
} from "../constants/financeiro.enum.js";
import { MovimentacoesContaExtrato } from "../repositories/extrato-bancario.repository.js";
import { extractDateOnly } from "./utils.js";

export interface PeriodoMensal {
  dataInicio: string;
  dataFim: string;
}

export interface MovimentacaoContaBancaria {
  id: string;
  conta_bancaria_id: string;
  data: string;
  createdAt: string;
  tipo: LancamentoTipo;
  origem: OrigemExtratoBancarioType;
  origem_label: string;
  descricao: string;
  valor: number;
  is_transferencia_interna: boolean;
  movimentacao_avulsa_id: string | null;
}

export interface ResumoMovimentacoesPeriodo {
  saldo_anterior: number;
  total_entradas: number;
  total_saidas: number;
  total_transferencias_entrada: number;
  total_transferencias_saida: number;
  resultado_periodo: number;
  saldo_final: number;
  movimentacoes_periodo: MovimentacaoContaBancaria[];
}

type MovimentacaoBase = Omit<MovimentacaoContaBancaria, "is_transferencia_interna" | "movimentacao_avulsa_id">;

export const arredondarMoeda = (valor: number): number => parseFloat(valor.toFixed(2));

export function getPeriodoMensal(mes: number, ano: number): PeriodoMensal {
  const ultimoDiaMes = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  const mesStr = String(mes).padStart(2, "0");
  return {
    dataInicio: `${ano}-${mesStr}-01`,
    dataFim: `${ano}-${mesStr}-${String(ultimoDiaMes).padStart(2, "0")}`,
  };
}

function unwrapSingle<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? val[0] ?? null : val;
}

function primeiraData(datas: Array<string | null | undefined>, fallback: string): string {
  for (const data of datas) {
    const dataStr = extractDateOnly(data);
    if (dataStr) return dataStr;
  }
  return fallback;
}

function formatarReferencia(mes?: number | null, ano?: number | null): string {
  return mes && ano ? `${String(mes).padStart(2, "0")}/${ano}` : "";
}

function criarMovimentacao(base: MovimentacaoBase): MovimentacaoContaBancaria {
  return { ...base, valor: arredondarMoeda(base.valor), is_transferencia_interna: false, movimentacao_avulsa_id: null };
}

export function montarMovimentacoesContaBancaria(
  dados: MovimentacoesContaExtrato,
  categoriasNomeMap: Map<string, string>,
  dataFallback: string
): MovimentacaoContaBancaria[] {
  const movimentacoes: MovimentacaoContaBancaria[] = [];
  const idsAvulsasNoEscopo = new Set(dados.movAvulsas.map((mov) => mov.id));

  for (const rec of dados.recebimentos) {
    const fatura = unwrapSingle(rec.fatura);
    const nomeCliente =
      unwrapSingle(fatura?.cliente)?.nome_fantasia || unwrapSingle(fatura?.unidade)?.nome_unidade || "Cliente";
    const referencia = formatarReferencia(fatura?.mes_competencia, fatura?.ano_competencia);
    const data = primeiraData([rec.data_recebimento, rec.created_at], dataFallback);

    movimentacoes.push(
      criarMovimentacao({
        id: `rec_${rec.id}`,
        conta_bancaria_id: rec.conta_bancaria_id,
        data,
        createdAt: rec.created_at || data,
        tipo: LANCAMENTO_TIPO.ENTRADA,
        origem: ORIGEM_EXTRATO_BANCARIO.FATURA_CLIENTE,
        origem_label: "Recebimento de Fatura",
        descricao: `Recebimento Fatura${referencia ? ` (${referencia})` : ""} - ${nomeCliente}`,
        valor: Number(rec.valor_alocado || 0),
      })
    );
  }

  for (const mov of dados.movAvulsas) {
    const isEntrada = mov.tipo_movimentacao === TIPO_MOVIMENTACAO_AVULSA.ENTRADA;
    const isTransferencia =
      mov.categoria === CATEGORIA_MOVIMENTACAO_AVULSA.TRANSFERENCIA_ENTRE_CONTAS || Boolean(mov.transferencia_par_id);
    const isTransferenciaInterna =
      isTransferencia && (!mov.transferencia_par_id || idsAvulsasNoEscopo.has(mov.transferencia_par_id));
    const data = primeiraData([mov.data_movimentacao, mov.created_at], dataFallback);
    const origemAvulsa = isEntrada ? ORIGEM_EXTRATO_BANCARIO.ENTRADA_AVULSA : ORIGEM_EXTRATO_BANCARIO.SAIDA_AVULSA;

    movimentacoes.push({
      ...criarMovimentacao({
        id: `avulsa_${mov.id}`,
        conta_bancaria_id: mov.conta_bancaria_id,
        data,
        createdAt: mov.created_at || data,
        tipo: isEntrada ? LANCAMENTO_TIPO.ENTRADA : LANCAMENTO_TIPO.SAIDA,
        origem: isTransferencia ? ORIGEM_EXTRATO_BANCARIO.TRANSFERENCIA_ENTRE_CONTAS : origemAvulsa,
        origem_label: isTransferencia
          ? "Transferência entre Contas"
          : categoriasNomeMap.get(mov.categoria) || (isEntrada ? "Entrada Avulsa" : "Saída Avulsa"),
        descricao: mov.descricao,
        valor: Number(mov.valor || 0),
      }),
      is_transferencia_interna: isTransferenciaInterna,
      movimentacao_avulsa_id: mov.id,
    });
  }

  for (const desp of dados.despesasPagas) {
    const data = primeiraData([desp.data_pagamento, desp.data_vencimento, desp.created_at], dataFallback);
    const valorPagoImplicito = desp.status === STATUS_DESPESA.PAGO ? desp.valor_previsto : 0;

    movimentacoes.push(
      criarMovimentacao({
        id: `desp_${desp.id}`,
        conta_bancaria_id: desp.conta_bancaria_id,
        data,
        createdAt: desp.created_at || data,
        tipo: LANCAMENTO_TIPO.SAIDA,
        origem: ORIGEM_EXTRATO_BANCARIO.DESPESA,
        origem_label: categoriasNomeMap.get(desp.categoria) || "Despesa Operacional",
        descricao: desp.descricao,
        valor: Number(desp.valor_pago || valorPagoImplicito || 0),
      })
    );
  }

  for (const pag of dados.pagamentosConvenios) {
    const fatura = unwrapSingle(pag.fatura);
    const nomeConvenio = unwrapSingle(fatura?.convenio)?.nome || "Convênio";
    const referencia = formatarReferencia(fatura?.mes_competencia, fatura?.ano_competencia);
    const data = primeiraData([pag.data_pagamento, pag.created_at], dataFallback);

    movimentacoes.push(
      criarMovimentacao({
        id: `conv_${pag.id}`,
        conta_bancaria_id: pag.conta_bancaria_id,
        data,
        createdAt: pag.created_at || data,
        tipo: LANCAMENTO_TIPO.SAIDA,
        origem: ORIGEM_EXTRATO_BANCARIO.CONVENIO,
        origem_label: "Fatura de Convênio",
        descricao: `Fatura Convênio${referencia ? ` (${referencia})` : ""} - ${nomeConvenio}`,
        valor: Number(pag.valor_pago || 0),
      })
    );
  }

  for (const ad of dados.adiantamentos) {
    const data = primeiraData([ad.data_pagamento, ad.data_confirmacao, ad.created_at], dataFallback);
    const nomeColaborador = unwrapSingle(ad.usuario)?.nome_completo || "Colaborador";

    movimentacoes.push(
      criarMovimentacao({
        id: `vale_${ad.id}`,
        conta_bancaria_id: ad.conta_bancaria_id,
        data,
        createdAt: ad.created_at || data,
        tipo: LANCAMENTO_TIPO.SAIDA,
        origem: ORIGEM_EXTRATO_BANCARIO.ADIANTAMENTO_COLABORADOR,
        origem_label: "Adiantamento (Vale)",
        descricao: `Adiantamento Salarial (Ref. ${formatarReferencia(ad.mes, ad.ano)}) - ${nomeColaborador}`,
        valor: Number(ad.valor || 0),
      })
    );
  }

  for (const sal of dados.salarios) {
    const data = primeiraData([sal.data_pagamento, sal.created_at], dataFallback);
    const nomeColaborador = unwrapSingle(sal.usuario)?.nome_completo || "Colaborador";

    movimentacoes.push(
      criarMovimentacao({
        id: `sal_${sal.id}`,
        conta_bancaria_id: sal.conta_bancaria_id,
        data,
        createdAt: sal.created_at || data,
        tipo: LANCAMENTO_TIPO.SAIDA,
        origem: ORIGEM_EXTRATO_BANCARIO.SALARIO_COLABORADOR,
        origem_label: "Salário / Fechamento",
        descricao: `Salário (Ref. ${formatarReferencia(sal.mes, sal.ano)}) - ${nomeColaborador}`,
        valor: Number(sal.saldo_final || 0),
      })
    );
  }

  return movimentacoes
    .filter((mov) => mov.valor > 0)
    .sort((a, b) => a.data.localeCompare(b.data) || a.createdAt.localeCompare(b.createdAt));
}

export function resumirMovimentacoesPeriodo(
  movimentacoes: MovimentacaoContaBancaria[],
  periodo: PeriodoMensal
): ResumoMovimentacoesPeriodo {
  let saldoAnterior = 0;
  let totalEntradas = 0;
  let totalSaidas = 0;
  let transferenciasEntrada = 0;
  let transferenciasSaida = 0;
  const movimentacoesPeriodo: MovimentacaoContaBancaria[] = [];

  for (const mov of movimentacoes) {
    const isEntrada = mov.tipo === LANCAMENTO_TIPO.ENTRADA;
    const valorComSinal = isEntrada ? mov.valor : -mov.valor;

    if (mov.data < periodo.dataInicio) {
      saldoAnterior += valorComSinal;
      continue;
    }
    if (mov.data > periodo.dataFim) continue;

    movimentacoesPeriodo.push(mov);
    if (isEntrada) {
      totalEntradas += mov.valor;
      if (mov.is_transferencia_interna) transferenciasEntrada += mov.valor;
    } else {
      totalSaidas += mov.valor;
      if (mov.is_transferencia_interna) transferenciasSaida += mov.valor;
    }
  }

  const resultadoPeriodo = arredondarMoeda(totalEntradas - totalSaidas);
  const saldoAnteriorArredondado = arredondarMoeda(saldoAnterior);

  return {
    saldo_anterior: saldoAnteriorArredondado,
    total_entradas: arredondarMoeda(totalEntradas),
    total_saidas: arredondarMoeda(totalSaidas),
    total_transferencias_entrada: arredondarMoeda(transferenciasEntrada),
    total_transferencias_saida: arredondarMoeda(transferenciasSaida),
    resultado_periodo: resultadoPeriodo,
    saldo_final: arredondarMoeda(saldoAnteriorArredondado + resultadoPeriodo),
    movimentacoes_periodo: movimentacoesPeriodo,
  };
}
