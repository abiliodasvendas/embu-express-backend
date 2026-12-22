import { messages } from "../constants/messages.js";
import { AppError } from "../errors/AppError.js";
import { AusenciaManual, ausenciaManualRepository } from "../repositories/ausencia-manual.repository.js";
import { TentativaInicioBloqueadaDetalhada, tentativaInicioBloqueadaRepository } from "../repositories/tentativa-inicio-bloqueada.repository.js";
import type { PontoLocation } from "./ponto.service.js";

export interface TurnosBloqueados {
    todos_os_turnos: boolean;
    colaborador_cliente_ids: number[];
}

export const bloqueiaTurno = (ausencia: AusenciaManual, colaboradorClienteId: number | null): boolean =>
    !colaboradorClienteId || ausencia.colaborador_cliente_id === null || ausencia.colaborador_cliente_id === colaboradorClienteId;

export const bloqueioInicioService = {
    async buscarAusenciaQueBloqueia(usuarioId: string, colaboradorClienteId: number | null, dataReferencia: string): Promise<AusenciaManual | null> {
        const ausencias = await ausenciaManualRepository.listarDoColaborador(usuarioId, dataReferencia);
        return ausencias.find(ausencia => bloqueiaTurno(ausencia, colaboradorClienteId)) ?? null;
    },

    async validarInicio(usuarioId: string, colaboradorClienteId: number | null, dataReferencia: string, location?: PontoLocation): Promise<void> {
        const ausencia = await this.buscarAusenciaQueBloqueia(usuarioId, colaboradorClienteId, dataReferencia);
        if (!ausencia) return;

        await tentativaInicioBloqueadaRepository.inserir({
            usuario_id: usuarioId,
            colaborador_cliente_id: colaboradorClienteId ?? ausencia.colaborador_cliente_id,
            ausencia_manual_id: ausencia.id,
            data_referencia: dataReferencia,
            latitude: location?.latitude ?? null,
            longitude: location?.longitude ?? null,
            precisao_metros: location?.accuracy ?? null
        });

        throw new AppError(messages.ponto.erro.inicioBloqueado, 403);
    },

    async listarTurnosBloqueados(usuarioId: string, dataReferencia: string): Promise<TurnosBloqueados> {
        const ausencias = await ausenciaManualRepository.listarDoColaborador(usuarioId, dataReferencia);
        return {
            todos_os_turnos: ausencias.some(ausencia => ausencia.colaborador_cliente_id === null),
            colaborador_cliente_ids: ausencias
                .map(ausencia => ausencia.colaborador_cliente_id)
                .filter((id): id is number => id !== null)
        };
    },

    async listarTentativas(dataReferencia: string): Promise<TentativaInicioBloqueadaDetalhada[]> {
        return tentativaInicioBloqueadaRepository.listarPorData(dataReferencia);
    }
};
