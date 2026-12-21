import { AusenciaManual, ausenciaManualRepository } from "../repositories/ausencia-manual.repository.js";

export interface MarcarAusenciaManualPayload {
  date: string;
  userId: string;
  colaboradorClienteId: number | null;
  criadoPor: string | null;
}

export const ManualAbsenceService = {
  async add({ date, userId, colaboradorClienteId, criadoPor }: MarcarAusenciaManualPayload): Promise<void> {
    await ausenciaManualRepository.upsert({
      usuario_id: userId,
      colaborador_cliente_id: colaboradorClienteId,
      data_referencia: date,
      criado_por: criadoPor
    });
  },

  async remove(date: string, userId: string, colaboradorClienteId: number | null): Promise<void> {
    await ausenciaManualRepository.removerDoTurno(userId, date, colaboradorClienteId);
  },

  async list(date: string): Promise<AusenciaManual[]> {
    return ausenciaManualRepository.listarPorData(date);
  }
};
