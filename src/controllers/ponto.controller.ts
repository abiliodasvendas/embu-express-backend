import { FastifyReply, FastifyRequest } from "fastify";
import { pontoService } from "../services/ponto.service.js";
import { pontoRelatorioService } from "../services/ponto-relatorio.service.js";
import { ManualAbsenceService } from "../services/manual-absence.service.js";
import { bloqueioInicioService } from "../services/bloqueio-inicio.service.js";
import { toLocalDateString } from "../utils/utils.js";
import { 
  createPontoSchema, 
  updatePontoSchema, 
  togglePontoSchema, 
  listPontoSchema, 
  relatorioMensalSchema, 
  iniciarPausaSchema, 
  finalizarPausaSchema, 
  espelhoPontoSchema,
  geolocalizacaoPontoSchema,
  manualAbsenceSchema,
  queryDateSchema,
  turnosBloqueadosHojeSchema
} from "../schemas/ponto.schema.js";
import { toAusenciaManualListDTO, toPontoDTO, toPontoListDTO, toTentativaInicioBloqueadaListDTO, toTurnosBloqueadosDTO } from "../types/dtos/ponto.dto.js";
import { z } from "zod";

import { AuthenticatedRequest } from "../types/request.type.js";
import { obterExecutor } from "../utils/executor.helper.js";

export const PontoController = {

  async addManualAbsence(request: AuthenticatedRequest, reply: FastifyReply) {
    const { date, userId, colaboradorClienteId } = manualAbsenceSchema.parse(request.body);
    await ManualAbsenceService.add({
      date,
      userId,
      colaboradorClienteId: colaboradorClienteId ?? null,
      criadoPor: request.user?.id ?? null
    });
    return reply.status(200).send({ success: true });
  },

  async removeManualAbsence(request: FastifyRequest, reply: FastifyReply) {
    const { date, userId, colaboradorClienteId } = manualAbsenceSchema.parse(request.query);
    await ManualAbsenceService.remove(date, userId, colaboradorClienteId ?? null);
    return reply.status(200).send({ success: true });
  },

  async listManualAbsences(request: FastifyRequest, reply: FastifyReply) {
    const { date } = queryDateSchema.parse(request.query);
    const result = await ManualAbsenceService.list(date);
    return reply.status(200).send(toAusenciaManualListDTO(result));
  },

  async getTurnosBloqueadosHoje(request: FastifyRequest, reply: FastifyReply) {
    const { usuarioId } = turnosBloqueadosHojeSchema.parse(request.query);
    const result = await bloqueioInicioService.listarTurnosBloqueados(usuarioId, toLocalDateString());
    return reply.status(200).send(toTurnosBloqueadosDTO(result));
  },

  async listTentativasBloqueadas(request: FastifyRequest, reply: FastifyReply) {
    const { date } = queryDateSchema.parse(request.query);
    const result = await bloqueioInicioService.listarTentativas(date);
    return reply.status(200).send(toTentativaInicioBloqueadaListDTO(result));
  },

  async register(request: FastifyRequest, reply: FastifyReply) {
    const data = createPontoSchema.parse(request.body);
    const result = await pontoService.registrarPonto(data);
    return reply.status(201).send(toPontoDTO(result));
  },

  async toggle(request: FastifyRequest, reply: FastifyReply) {
    const { usuario_id, location, km, cliente_id, empresa_id, colaborador_cliente_id } = togglePontoSchema.parse(request.body);
    const result = await pontoService.togglePonto(
        usuario_id, 
        location ?? undefined, 
        km ?? undefined, 
        cliente_id ?? undefined, 
        empresa_id ?? undefined, 
        colaborador_cliente_id ?? undefined
    );
    return reply.status(200).send({
        action: result.action,
        record: toPontoDTO(result.record)
    });
  },

  async update(request: FastifyRequest, reply: FastifyReply) {
    const { id } = z.object({ id: z.string().transform(Number) }).parse(request.params);
    const data = updatePontoSchema.parse(request.body);
    const result = await pontoService.updatePonto(id, data);
    return reply.status(200).send(toPontoDTO(result));
  },

  async delete(request: FastifyRequest, reply: FastifyReply) {
    const { id } = z.object({ id: z.string().transform(Number) }).parse(request.params);
    await pontoService.deletePonto(id);
    return reply.status(204).send();
  },

  async getOne(request: AuthenticatedRequest, reply: FastifyReply) {
    const { id } = z.object({ id: z.string().transform(Number) }).parse(request.params);
    const result = await pontoService.getPontoVisivel(id, obterExecutor(request));
    if (!result) return reply.status(404).send({ error: "Registro não encontrado" });
    return reply.status(200).send(toPontoDTO(result));
  },

  async list(request: FastifyRequest, reply: FastifyReply) {
    const filtros = listPontoSchema.parse(request.query);
    const result = await pontoService.listPontos(filtros);
    return reply.status(200).send(toPontoListDTO(result));
  },

  async getHoje(request: FastifyRequest, reply: FastifyReply) {
    const { usuarioId } = z.object({ usuarioId: z.string().uuid() }).parse({
        ...(request.params as object),
        ...(request.query as object)
    });
    const result = await pontoService.getPontoHoje(usuarioId);
    return reply.status(200).send(result ? toPontoDTO(result) : null);
  },

  async getUltimoKm(request: FastifyRequest, reply: FastifyReply) {
    const { usuarioId } = z.object({ usuarioId: z.string().uuid() }).parse(request.params);
    const result = await pontoService.getUltimoKm(usuarioId);
    return reply.send({ km: result });
  },

  async relatorioMensal(request: FastifyRequest, reply: FastifyReply) {
    const { usuario_id, mes, ano } = relatorioMensalSchema.parse({
        ...(request.params as object),
        ...(request.query as object)
    });
    const result = await pontoService.getRelatorioMensal(usuario_id, mes, ano);
    return reply.status(200).send(result);
  },

  async espelhoPonto(request: FastifyRequest, reply: FastifyReply) {
    const { params, querystring } = espelhoPontoSchema.parse({
        params: request.params,
        querystring: request.query
    });
    const mes = querystring.mes || (new Date().getMonth() + 1);
    const ano = querystring.ano || new Date().getFullYear();
    
    const result = await pontoRelatorioService.getEspelhoPonto(params.usuario_id, mes, ano);
    return reply.status(200).send(result);
  },

  async iniciarPausa(request: FastifyRequest, reply: FastifyReply) {
    const { id } = request.params as any;
    const data = iniciarPausaSchema.parse({
        ...(request.body as object),
        ponto_id: (request.body as any).ponto_id || (id ? Number(id) : undefined)
    });
    const result = await pontoService.iniciarPausa(data);
    return reply.status(201).send(result);
  },

  async finalizarPausa(request: FastifyRequest, reply: FastifyReply) {
    const { id: paramId } = (request.params as any) || {};
    const { id: bodyId } = (request.body as any) || {};
    const pausa_id = paramId ? Number(paramId) : bodyId;

    if (!pausa_id) {
        return reply.status(400).send({ 
            status: "error", 
            message: "ID da pausa é obrigatório." 
        });
    }

    const data = finalizarPausaSchema.parse(request.body);
    const result = await pontoService.finalizarPausa(pausa_id, data);
    return reply.status(200).send(result);
  },

  async geolocalizacaoMensal(request: FastifyRequest, reply: FastifyReply) {
    const { params, querystring } = geolocalizacaoPontoSchema.parse({
        params: request.params,
        querystring: request.query
    });
    
    const mes = querystring.mes || (new Date().getMonth() + 1);
    const ano = querystring.ano || new Date().getFullYear();
    
    const result = await pontoService.getGeolocalizacaoMensal(params.usuario_id, mes, ano);
    return reply.status(200).send(result);
  }
};
