import { FastifyReply } from "fastify";
import { ZodType } from "zod";
import { messages } from "../constants/messages.js";
import { AppError } from "../errors/AppError.js";
import { LeadTabela } from "../repositories/lead.repository.js";
import {
  editarLeadClienteSchema,
  editarLeadMotoboySchema,
  filtrosLeadClienteSchema,
  filtrosLeadMotoboySchema,
  leadIdParamSchema,
  mudarStatusLeadClienteSchema,
  mudarStatusLeadMotoboySchema,
  notaLeadSchema,
} from "../schemas/crm.schema.js";
import { leadClienteService } from "../services/lead-cliente.service.js";
import { LeadCrmService } from "../services/lead-crm.service.js";
import { leadMotoboyService } from "../services/lead-motoboy.service.js";
import type { TablesUpdate } from "../types/database.types.js";
import { toLeadDetalheDTO, toLeadResumoDTO } from "../types/dtos/crm.dto.js";
import { AuthenticatedRequest } from "../types/request.type.js";

interface CrmControllerConfig<T extends LeadTabela, F> {
  service: LeadCrmService<T>;
  listar: (filtros: F) => Promise<unknown>;
  filtrosSchema: ZodType<F>;
  mudarStatusSchema: typeof mudarStatusLeadMotoboySchema | typeof mudarStatusLeadClienteSchema;
  editarSchema: ZodType<TablesUpdate<T>>;
}

function usuarioLogado(request: AuthenticatedRequest): string {
  const usuarioId = request.user?.id;
  if (!usuarioId) throw new AppError(messages.auth.erro.tokenInvalido, 401);
  return usuarioId;
}

function criarCrmController<T extends LeadTabela, F>(config: CrmControllerConfig<T, F>) {
  return {
    async listar(request: AuthenticatedRequest, reply: FastifyReply) {
      const filtros = config.filtrosSchema.parse(request.query);
      return reply.send(await config.listar(filtros));
    },

    async resumo(_request: AuthenticatedRequest, reply: FastifyReply) {
      return reply.send(toLeadResumoDTO(await config.service.resumo()));
    },

    async detalhar(request: AuthenticatedRequest, reply: FastifyReply) {
      const { id } = leadIdParamSchema.parse(request.params);
      return reply.send(toLeadDetalheDTO(await config.service.detalhar(id)));
    },

    async mudarStatus(request: AuthenticatedRequest, reply: FastifyReply) {
      const { id } = leadIdParamSchema.parse(request.params);
      const entrada = config.mudarStatusSchema.parse(request.body);
      return reply.send(await config.service.mudarStatus(id, entrada, usuarioLogado(request)));
    },

    async editar(request: AuthenticatedRequest, reply: FastifyReply) {
      const { id } = leadIdParamSchema.parse(request.params);
      const dados = config.editarSchema.parse(request.body);
      return reply.send(await config.service.editar(id, dados, usuarioLogado(request)));
    },

    async adicionarNota(request: AuthenticatedRequest, reply: FastifyReply) {
      const { id } = leadIdParamSchema.parse(request.params);
      const { texto } = notaLeadSchema.parse(request.body);
      await config.service.adicionarNota(id, texto, usuarioLogado(request));
      return reply.status(201).send();
    },
  };
}

export const CrmMotoboyController = criarCrmController({
  service: leadMotoboyService,
  listar: (filtros) => leadMotoboyService.listarComFiltros(filtros),
  filtrosSchema: filtrosLeadMotoboySchema,
  mudarStatusSchema: mudarStatusLeadMotoboySchema,
  editarSchema: editarLeadMotoboySchema,
});

export const CrmClienteController = criarCrmController({
  service: leadClienteService,
  listar: (filtros) => leadClienteService.listarComFiltros(filtros),
  filtrosSchema: filtrosLeadClienteSchema,
  mudarStatusSchema: mudarStatusLeadClienteSchema,
  editarSchema: editarLeadClienteSchema,
});

export type CrmController = ReturnType<typeof criarCrmController>;
