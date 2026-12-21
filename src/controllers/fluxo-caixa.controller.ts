import { FastifyRequest, FastifyReply } from "fastify";
import { fluxoCaixaService } from "../services/fluxo-caixa.service.js";
import { fluxoCaixaQuerySchema } from "../schemas/fluxo-caixa.schema.js";

export const fluxoCaixaController = {
  async get(request: FastifyRequest, reply: FastifyReply) {
    const { mes, ano, empresa_id } = fluxoCaixaQuerySchema.parse(request.query);
    const result = await fluxoCaixaService.getFluxoCaixa(mes, ano, empresa_id);
    return reply.send(result);
  },
};
