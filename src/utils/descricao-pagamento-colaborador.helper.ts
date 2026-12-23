export function formatarReferencia(mes?: number | null, ano?: number | null): string {
  return mes && ano ? `${String(mes).padStart(2, "0")}/${ano}` : "";
}

function descreverPagamento(rotulo: string, mes: number, ano: number, nomeColaborador: string): string {
  return `${rotulo} (Ref. ${formatarReferencia(mes, ano)}) - ${nomeColaborador}`;
}

export function descreverContratoColaborador(mes: number, ano: number, nomeColaborador: string): string {
  return descreverPagamento("Contrato", mes, ano, nomeColaborador);
}

export function descreverAdiantamentoColaborador(mes: number, ano: number, nomeColaborador: string): string {
  return descreverPagamento("Adiantamento de Serviço Prestado", mes, ano, nomeColaborador);
}
