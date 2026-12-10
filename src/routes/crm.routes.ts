import { FastifyInstance, FastifyPluginAsync } from "fastify";
import { PERMISSIONS, PermissionKey } from "../constants/permissions.enum.js";
import { CrmClienteController, CrmController, CrmMotoboyController } from "../controllers/crm.controller.js";
import { verifyPermissao } from "../middlewares/auth.middleware.js";

function registrarRotasLead(app: FastifyInstance, controller: CrmController, ver: PermissionKey, editar: PermissionKey) {
  app.get("/", { preHandler: [verifyPermissao(ver)] }, controller.listar);
  app.get("/resumo", { preHandler: [verifyPermissao(ver)] }, controller.resumo);
  app.get("/:id", { preHandler: [verifyPermissao(ver)] }, controller.detalhar);
  app.patch("/:id/status", { preHandler: [verifyPermissao(editar)] }, controller.mudarStatus);
  app.put("/:id", { preHandler: [verifyPermissao(editar)] }, controller.editar);
  app.post("/:id/notas", { preHandler: [verifyPermissao(editar)] }, controller.adicionarNota);
}

export const crmMotoboyRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  registrarRotasLead(app, CrmMotoboyController, PERMISSIONS.CRM_MOTOBOYS.VER, PERMISSIONS.CRM_MOTOBOYS.EDITAR);
};

export const crmClienteRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  registrarRotasLead(app, CrmClienteController, PERMISSIONS.CRM_CLIENTES.VER, PERMISSIONS.CRM_CLIENTES.EDITAR);
};
