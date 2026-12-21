import { LANCAMENTO_TIPO, LancamentoTipo, STATUS_DESPESA } from "../constants/financeiro.enum.js";
import { PendenciasEmAberto } from "../repositories/caixa.repository.js";
import type { ContaPagarItem } from "../services/contas-pagar.service.js";
import { ContaBancaria, DespesaOperacional, FaturaCliente } from "../types/database.js";
import { arredondarMoeda } from "./movimentacao-conta-bancaria.helper.js";

export interface PendenciaCaixa {
  id: string;
  tipo: LancamentoTipo;
  descricao: string;
  data_vencimento: string;
  valor: number;
  empresa_id: number | null;
  conta_bancaria_id: string | null;
}

export interface FontesPendenciasCaixa {
  emAberto: PendenciasEmAberto;
  faturasPrevistas: FaturaCliente[];
  despesasPrevistas: DespesaOperacional[];
  itensColaboradores: ContaPagarItem[];
}

export interface TotaisPendencias {
  falta_receber: number;
  falta_pagar: number;
}

function unwrapSingle<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? val[0] ?? null : val;
}

const valorPendente = (total: number | null | undefined, pago: number | null | undefined): number =>
  arredondarMoeda(Math.max(0, Number(total || 0) - Number(pago || 0)));

export function montarPendenciasCaixa(fontes: FontesPendenciasCaixa, dataLimite: string): PendenciaCaixa[] {
  const { emAberto, faturasPrevistas, despesasPrevistas, itensColaboradores } = fontes;

  const faturasReais: PendenciaCaixa[] = emAberto.faturasClientes.map((fat) => {
    const unidade = unwrapSingle(fat.unidade);
    const nomeCliente = unwrapSingle(fat.cliente)?.nome_fantasia || unidade?.nome_unidade || "Cliente";
    return {
      id: `fat_${fat.id}`,
      tipo: LANCAMENTO_TIPO.ENTRADA,
      descricao: `Fatura - ${nomeCliente}`,
      data_vencimento: fat.data_vencimento,
      valor: valorPendente(fat.valor_faturado, fat.valor_pago),
      empresa_id: fat.empresa_id,
      conta_bancaria_id: unidade?.conta_bancaria_padrao_id || null,
    };
  });

  const faturasProjetadas: PendenciaCaixa[] = faturasPrevistas.map((fat) => ({
    id: `fat_${fat.id}`,
    tipo: LANCAMENTO_TIPO.ENTRADA,
    descricao: `Fatura prevista - ${fat.cliente?.nome_fantasia || fat.unidade?.nome_unidade || "Cliente"}`,
    data_vencimento: fat.data_vencimento,
    valor: valorPendente(fat.valor_faturado, fat.valor_pago),
    empresa_id: fat.empresa_id,
    conta_bancaria_id: fat.unidade?.conta_bancaria_padrao_id || null,
  }));

  const despesas: PendenciaCaixa[] = [...emAberto.despesas, ...despesasPrevistas].map((desp) => ({
    id: `desp_${desp.id}`,
    tipo: LANCAMENTO_TIPO.SAIDA,
    descricao: desp.descricao,
    data_vencimento: desp.data_vencimento,
    valor: valorPendente(desp.valor_previsto, desp.valor_pago),
    empresa_id: desp.empresa_id ?? null,
    conta_bancaria_id: desp.conta_bancaria_id ?? null,
  }));

  const convenios: PendenciaCaixa[] = emAberto.faturasConvenios.map((conv) => ({
    id: `conv_${conv.id}`,
    tipo: LANCAMENTO_TIPO.SAIDA,
    descricao: `Convênio - ${unwrapSingle(conv.convenio)?.nome || "Parceiro"}`,
    data_vencimento: conv.data_vencimento,
    valor: valorPendente(conv.valor_total_fatura, conv.valor_pago),
    empresa_id: conv.empresa_id,
    conta_bancaria_id: conv.conta_bancaria_id,
  }));

  const colaboradores: PendenciaCaixa[] = itensColaboradores
    .filter((item) => item.status !== STATUS_DESPESA.PAGO)
    .map((item) => ({
      id: item.id,
      tipo: LANCAMENTO_TIPO.SAIDA,
      descricao: item.descricao,
      data_vencimento: item.data_vencimento,
      valor: arredondarMoeda(Number(item.saldo_pendente || 0)),
      empresa_id: item.empresa_id ?? null,
      conta_bancaria_id: item.conta_bancaria_id ?? null,
    }));

  return [...faturasReais, ...faturasProjetadas, ...despesas, ...convenios, ...colaboradores].filter(
    (pendencia) => pendencia.valor > 0 && pendencia.data_vencimento <= dataLimite
  );
}

export function filtrarPendenciasPorEmpresa(
  pendencias: PendenciaCaixa[],
  empresaId: number | undefined,
  shareHolding: number
): PendenciaCaixa[] {
  if (!empresaId) return pendencias;

  return pendencias
    .filter((pendencia) => pendencia.empresa_id === null || Number(pendencia.empresa_id) === Number(empresaId))
    .map((pendencia) =>
      pendencia.empresa_id === null
        ? { ...pendencia, valor: arredondarMoeda(pendencia.valor * shareHolding), empresa_id: empresaId }
        : pendencia
    );
}

export function vincularPendenciasAsContas(
  pendencias: PendenciaCaixa[],
  contas: ContaBancaria[]
): PendenciaCaixa[] {
  const idsContas = new Set(contas.map((conta) => conta.id));
  const contaPadraoPorEmpresa = new Map<number, string>();
  for (const conta of contas) {
    if (conta.empresa_id && !contaPadraoPorEmpresa.has(conta.empresa_id)) {
      contaPadraoPorEmpresa.set(conta.empresa_id, conta.id);
    }
  }

  return pendencias.map((pendencia) => {
    if (pendencia.conta_bancaria_id && idsContas.has(pendencia.conta_bancaria_id)) return pendencia;
    const contaPadrao = pendencia.empresa_id ? contaPadraoPorEmpresa.get(pendencia.empresa_id) : undefined;
    return { ...pendencia, conta_bancaria_id: contaPadrao ?? null };
  });
}

export function totalizarPendencias(pendencias: PendenciaCaixa[]): TotaisPendencias {
  const totais = pendencias.reduce(
    (acc, pendencia) => {
      if (pendencia.tipo === LANCAMENTO_TIPO.ENTRADA) acc.falta_receber += pendencia.valor;
      else acc.falta_pagar += pendencia.valor;
      return acc;
    },
    { falta_receber: 0, falta_pagar: 0 }
  );

  return {
    falta_receber: arredondarMoeda(totais.falta_receber),
    falta_pagar: arredondarMoeda(totais.falta_pagar),
  };
}
