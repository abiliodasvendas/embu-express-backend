import { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { AuthenticatedRequest } from "../types/request.type.js";
import {
  categoriaItemService,
  itemEquipamentoService,
} from "../services/item-equipamento.service.js";
import { alocacaoItemService } from "../services/alocacao-item.service.js";
import {
  categoriaItemSchema,
  itemEquipamentoSchema,
  associarItemSchema,
  devolverItemSchema,
} from "../schemas/item-equipamento.schema.js";

export const ItemEquipamentoController = {
  async listCategorias(request: FastifyRequest, reply: FastifyReply) {
    const categorias = await categoriaItemService.listCategorias();
    return reply.status(200).send(categorias);
  },

  async createCategoria(request: FastifyRequest, reply: FastifyReply) {
    const { nome } = categoriaItemSchema.parse(request.body);
    const result = await categoriaItemService.createCategoria(nome);
    return reply.status(201).send(result);
  },

  async updateCategoria(request: FastifyRequest, reply: FastifyReply) {
    const { id } = z.object({ id: z.string().transform(Number) }).parse(request.params);
    const { nome } = categoriaItemSchema.parse(request.body);
    const result = await categoriaItemService.updateCategoria(id, nome);
    return reply.status(200).send(result);
  },

  async deleteCategoria(request: FastifyRequest, reply: FastifyReply) {
    const { id } = z.object({ id: z.string().transform(Number) }).parse(request.params);
    await categoriaItemService.deleteCategoria(id);
    return reply.status(200).send({ success: true });
  },

  async listItens(request: FastifyRequest, reply: FastifyReply) {
    const itens = await itemEquipamentoService.listItens();
    return reply.status(200).send(itens);
  },

  async createItem(request: FastifyRequest, reply: FastifyReply) {
    const { nome, categoria_id, ativo } = itemEquipamentoSchema.parse(request.body);
    const result = await itemEquipamentoService.createItem(nome, categoria_id, ativo);
    return reply.status(201).send(result);
  },

  async updateItem(request: FastifyRequest, reply: FastifyReply) {
    const { id } = z.object({ id: z.string().transform(Number) }).parse(request.params);
    const { nome, categoria_id, ativo } = itemEquipamentoSchema.parse(request.body);
    const result = await itemEquipamentoService.updateItem(id, nome, categoria_id, ativo);
    return reply.status(200).send(result);
  },

  async deleteItem(request: FastifyRequest, reply: FastifyReply) {
    const { id } = z.object({ id: z.string().transform(Number) }).parse(request.params);
    await itemEquipamentoService.deleteItem(id);
    return reply.status(200).send({ success: true });
  },

  async associarItens(request: AuthenticatedRequest, reply: FastifyReply) {
    const dados = associarItemSchema.parse(request.body);
    const result = await alocacaoItemService.alocarItens(dados, request.user?.id);
    return reply.status(201).send(result);
  },

  async listAlocadosPorItem(request: FastifyRequest, reply: FastifyReply) {
    const { id } = z.object({ id: z.string().transform(Number) }).parse(request.params);
    const alocados = await alocacaoItemService.listarEmAbertoPorItem(id);
    return reply.status(200).send(alocados);
  },

  async listItensColaborador(request: FastifyRequest, reply: FastifyReply) {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const itens = await alocacaoItemService.listarPorColaborador(id);
    return reply.status(200).send(itens);
  },

  async devolverItem(request: AuthenticatedRequest, reply: FastifyReply) {
    const { id } = z.object({ id: z.string().transform(Number) }).parse(request.params);
    const dados = devolverItemSchema.parse(request.body);
    await alocacaoItemService.devolverItem(id, dados, request.user?.id);
    return reply.status(200).send({ success: true });
  },

  async devolverTodosItensColaborador(request: AuthenticatedRequest, reply: FastifyReply) {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const dados = devolverItemSchema.parse(request.body);
    await alocacaoItemService.devolverTodosDoColaborador(id, dados, request.user?.id);
    return reply.status(200).send({ success: true });
  },

  async desfazerDevolucao(request: FastifyRequest, reply: FastifyReply) {
    const { id } = z.object({ id: z.string().transform(Number) }).parse(request.params);
    await alocacaoItemService.desfazerDevolucao(id);
    return reply.status(200).send({ success: true });
  },
};
