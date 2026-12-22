import { logger } from "../config/logger.js";
import { ATIVMOB_MENSAGENS } from "../constants/ativmob-webhook.enum.js";
import { AppError } from "../errors/AppError.js";
import { ativMobWebhookRepository } from "../repositories/ativmob-webhook.repository.js";
import { AtivMobWebhookResponseDTO } from "../types/dtos/ativmob-webhook.dto.js";
import { extrairEventosAtivMob, montarRegistroAtivMob } from "../utils/ativmob-webhook.helper.js";

export const ativMobWebhookService = {
  async processWebhook(corpo: unknown): Promise<AtivMobWebhookResponseDTO> {
    const eventos = extrairEventosAtivMob(corpo);
    logger.info({ eventCount: eventos.length }, "[AtivMobWebhookService] Processando lote de eventos da AtivMob");

    let falhas = 0;
    for (const evento of eventos) {
      const salvo = await this.processSingleEvent(evento);
      if (!salvo) falhas++;
    }

    if (falhas > 0) throw new AppError(ATIVMOB_MENSAGENS.FALHA_AO_SALVAR, 500);

    return {
      resultCode: 0,
      resultMsg: "OK",
      received: true,
      events_count: eventos.length,
    };
  },

  async processSingleEvent(eventoOriginal: unknown): Promise<boolean> {
    const registro = montarRegistroAtivMob(eventoOriginal);
    const identificacao = {
      eventId: registro.event_id,
      eventTitle: registro.event_title,
      codigoRoteiro: registro.codigo_roteiro,
      status: registro.status,
    };

    try {
      await ativMobWebhookRepository.insertEvent(registro);
      logger.info(identificacao, "[AtivMobWebhookService] Evento AtivMob persistido com sucesso");
      return true;
    } catch (error) {
      const { message, code } = error as { message?: string; code?: string };
      logger.error(
        { ...identificacao, error: message, code },
        "[AtivMobWebhookService] Erro ao persistir evento individual AtivMob"
      );
      return false;
    }
  },
};
