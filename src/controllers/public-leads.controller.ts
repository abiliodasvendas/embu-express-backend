import { FastifyReply, FastifyRequest } from "fastify";
import { publicLeadClienteSchema, publicLeadMotoboySchema } from "../schemas/crm.schema.js";
import { leadClienteService } from "../services/lead-cliente.service.js";
import { leadMotoboyService } from "../services/lead-motoboy.service.js";
import { toPublicLeadRespostaDTO } from "../types/dtos/crm.dto.js";

export const PublicLeadsController = {
  async receberMotoboy(request: FastifyRequest, reply: FastifyReply) {
    const entrada = publicLeadMotoboySchema.parse(request.body);
    const resultado = await leadMotoboyService.receberFormularioSite(entrada);
    return reply.status(201).send(toPublicLeadRespostaDTO(resultado));
  },

  async receberCliente(request: FastifyRequest, reply: FastifyReply) {
    const entrada = publicLeadClienteSchema.parse(request.body);
    const resultado = await leadClienteService.receberFormularioSite(entrada);
    return reply.status(201).send(toPublicLeadRespostaDTO(resultado));
  },
};
