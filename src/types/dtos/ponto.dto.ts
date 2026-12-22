import { Client, Usuario, RegistroPonto, PontoLocation, DetalhesCalculo, Pausa } from "../../types/database.js";
import type { SITUACAO_ATIVIDADE } from "../../constants/ponto.enum.js";
import type { AusenciaManual } from "../../repositories/ausencia-manual.repository.js";
import type { TentativaInicioBloqueadaDetalhada } from "../../repositories/tentativa-inicio-bloqueada.repository.js";
import type { TurnosBloqueados } from "../../services/bloqueio-inicio.service.js";

export interface PontoDTO {
  id: number;
  usuario_id: string;
  data_referencia: string;
  entrada_hora?: string | null;
  saida_hora?: string | null;
  entrada_km?: number | null;
  saida_km?: number | null;
  total_horas?: string | null;
  status_entrada: string;
  status_saida?: string;
  saldo_minutos?: number | null;
  location?: PontoLocation | null;
  cliente_id?: number | null;
  empresa_id?: number | null;
  colaborador_cliente_id?: number | null;
  detalhes_calculo?: DetalhesCalculo | null;
  pausas?: Pausa[] | null;
  usuario?: Usuario | null;
  cliente?: any | null;
  colaborador_cliente?: any | null;
  observacao?: string | null;
  situacao?: SITUACAO_ATIVIDADE;
  ausencia_manual?: boolean;
}

export function toPontoDTO(ponto: any): PontoDTO {
  return {
    id: ponto.id,
    usuario_id: ponto.usuario_id,
    data_referencia: ponto.data_referencia,
    entrada_hora: ponto.entrada_hora,
    saida_hora: ponto.saida_hora,
    entrada_km: ponto.entrada_km,
    saida_km: ponto.saida_km,
    total_horas: ponto.detalhes_calculo?.resumo?.total_trabalhado || ponto.detalhes_calculo?.resumo?.horas_trabalhadas,
    status_entrada: ponto.status_entrada,
    status_saida: ponto.status_saida,
    saldo_minutos: ponto.saldo_minutos,
    location: ponto.entrada_loc,
    cliente_id: ponto.cliente_id,
    empresa_id: ponto.empresa_id,
    colaborador_cliente_id: ponto.colaborador_cliente_id ?? ponto.colaborador_cliente?.id ?? null,
    detalhes_calculo: ponto.detalhes_calculo,
    pausas: ponto.pausas || [],
    usuario: ponto.usuario,
    cliente: ponto.cliente,
    colaborador_cliente: ponto.colaborador_cliente,
    observacao: ponto.observacao,
    situacao: ponto.situacao,
    ausencia_manual: ponto.ausencia_manual
  };
}

export function toPontoListDTO(pontos: RegistroPonto[]): PontoDTO[] {
  return pontos.map(toPontoDTO);
}

export interface ControlePontoPublicoDTO extends Pick<
  RegistroPonto,
  | "id" | "usuario_id" | "data_referencia" | "entrada_hora" | "saida_hora" | "status_entrada" | "status_saida"
  | "saldo_minutos" | "cliente_id" | "colaborador_cliente_id" | "detalhes_calculo" | "situacao"
> {
  usuario: Pick<Usuario, "id" | "nome_completo"> | null;
  cliente: Pick<Client, "nome_fantasia"> | null;
}

export function toControlePontoPublicoListDTO(registros: RegistroPonto[]): ControlePontoPublicoDTO[] {
  return registros.map(registro => ({
    id: registro.id,
    usuario_id: registro.usuario_id,
    data_referencia: registro.data_referencia,
    entrada_hora: registro.entrada_hora,
    saida_hora: registro.saida_hora,
    status_entrada: registro.status_entrada,
    status_saida: registro.status_saida,
    saldo_minutos: registro.saldo_minutos,
    cliente_id: registro.cliente_id,
    colaborador_cliente_id: registro.colaborador_cliente_id,
    detalhes_calculo: registro.detalhes_calculo,
    situacao: registro.situacao,
    usuario: registro.usuario ? { id: registro.usuario.id, nome_completo: registro.usuario.nome_completo } : null,
    cliente: registro.cliente ? { nome_fantasia: registro.cliente.nome_fantasia } : null
  }));
}

export interface AusenciaManualDTO {
  usuario_id: string;
  colaborador_cliente_id: number | null;
  data_referencia: string;
}

export function toAusenciaManualListDTO(ausencias: AusenciaManual[]): AusenciaManualDTO[] {
  return ausencias.map(ausencia => ({
    usuario_id: ausencia.usuario_id,
    colaborador_cliente_id: ausencia.colaborador_cliente_id,
    data_referencia: ausencia.data_referencia
  }));
}

export type TurnosBloqueadosDTO = TurnosBloqueados;

export function toTurnosBloqueadosDTO(turnos: TurnosBloqueados): TurnosBloqueadosDTO {
  return {
    todos_os_turnos: turnos.todos_os_turnos,
    colaborador_cliente_ids: turnos.colaborador_cliente_ids
  };
}

export interface TentativaInicioBloqueadaDTO {
  id: string;
  usuario_id: string;
  usuario_nome: string | null;
  colaborador_cliente_id: number | null;
  cliente_nome: string | null;
  data_referencia: string;
  tentado_em: string;
}

export function toTentativaInicioBloqueadaListDTO(tentativas: TentativaInicioBloqueadaDetalhada[]): TentativaInicioBloqueadaDTO[] {
  return tentativas.map(tentativa => ({
    id: tentativa.id,
    usuario_id: tentativa.usuario_id,
    usuario_nome: tentativa.usuario?.nome_completo ?? null,
    colaborador_cliente_id: tentativa.colaborador_cliente_id,
    cliente_nome: tentativa.colaborador_cliente?.cliente?.nome_fantasia ?? null,
    data_referencia: tentativa.data_referencia,
    tentado_em: tentativa.tentado_em
  }));
}
