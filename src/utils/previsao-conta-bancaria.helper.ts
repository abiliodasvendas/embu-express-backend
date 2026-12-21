import { STATUS_DESPESA } from "../constants/financeiro.enum.js";
import { PendenciasParaPrevisao } from "../repositories/conta-bancaria.repository.js";
import type { ContaPagarItem } from "../services/contas-pagar.service.js";
import { ContaBancaria } from "../types/database.js";
import { arredondarMoeda } from "./movimentacao-conta-bancaria.helper.js";

export interface PrevisaoContaBancaria {
  entradas_previstas: number;
  saidas_previstas: number;
}

interface ContextoPrevisao {
  mes: number;
  ano: number;
  pendencias: PendenciasParaPrevisao;
  itensColaboradores: ContaPagarItem[];
  contaPadraoPorEmpresa: Map<number, string>;
}

interface PendenciaVinculavel {
  conta_bancaria_id?: string | null;
  empresa_id?: number | null;
  mes_competencia?: number | null;
  ano_competencia?: number | null;
}

export function mapearContaPadraoPorEmpresa(contas: ContaBancaria[]): Map<number, string> {
  const contaPadraoPorEmpresa = new Map<number, string>();
  for (const conta of contas) {
    if (conta.empresa_id && !contaPadraoPorEmpresa.has(conta.empresa_id)) {
      contaPadraoPorEmpresa.set(conta.empresa_id, conta.id);
    }
  }
  return contaPadraoPorEmpresa;
}

function isDaCompetencia(pendencia: PendenciaVinculavel, mes: number, ano: number): boolean {
  return (
    (!pendencia.mes_competencia || pendencia.mes_competencia === mes) &&
    (!pendencia.ano_competencia || pendencia.ano_competencia === ano)
  );
}

function isContaPadraoDaEmpresa(
  conta: ContaBancaria,
  empresaId: number | null | undefined,
  contaPadraoPorEmpresa: Map<number, string>
): boolean {
  return Boolean(conta.empresa_id && empresaId === conta.empresa_id && contaPadraoPorEmpresa.get(conta.empresa_id) === conta.id);
}

function pertenceAConta(
  conta: ContaBancaria,
  pendencia: PendenciaVinculavel,
  contaPadraoPorEmpresa: Map<number, string>
): boolean {
  if (pendencia.conta_bancaria_id) return pendencia.conta_bancaria_id === conta.id;
  return isContaPadraoDaEmpresa(conta, pendencia.empresa_id, contaPadraoPorEmpresa);
}

const valorPendente = (total: number | null | undefined, pago: number | null | undefined): number =>
  Math.max(0, Number(total || 0) - Number(pago || 0));

export function calcularPrevisaoConta(conta: ContaBancaria, contexto: ContextoPrevisao): PrevisaoContaBancaria {
  const { mes, ano, pendencias, itensColaboradores, contaPadraoPorEmpresa } = contexto;

  const entradasPrevistas = pendencias.faturasClientesPendentes
    .filter((fat) => isDaCompetencia(fat, mes, ano) && isContaPadraoDaEmpresa(conta, fat.empresa_id, contaPadraoPorEmpresa))
    .reduce((total, fat) => total + valorPendente(fat.valor_faturado, fat.valor_pago), 0);

  const saidasDespesas = pendencias.despesasPendentes
    .filter((desp) => isDaCompetencia(desp, mes, ano) && pertenceAConta(conta, desp, contaPadraoPorEmpresa))
    .reduce((total, desp) => total + valorPendente(desp.valor_previsto, desp.valor_pago), 0);

  const saidasConvenios = pendencias.conveniosPendentes
    .filter((conv) => isDaCompetencia(conv, mes, ano) && pertenceAConta(conta, conv, contaPadraoPorEmpresa))
    .reduce((total, conv) => total + valorPendente(conv.valor_total_fatura, conv.valor_pago), 0);

  const saidasColaboradores = itensColaboradores
    .filter(
      (item) =>
        item.status !== STATUS_DESPESA.PAGO &&
        item.saldo_pendente > 0 &&
        pertenceAConta(conta, item, contaPadraoPorEmpresa)
    )
    .reduce((total, item) => total + Number(item.saldo_pendente || 0), 0);

  return {
    entradas_previstas: arredondarMoeda(entradasPrevistas),
    saidas_previstas: arredondarMoeda(saidasDespesas + saidasConvenios + saidasColaboradores),
  };
}
