import { FastifyInstance, FastifyPluginAsync } from "fastify";
import { PUBLIC_LEADS_ROUTES } from "../constants/crm.enum.js";
import { messages } from "../constants/messages.js";
import { PublicLeadsController } from "../controllers/public-leads.controller.js";
import { AppError } from "../errors/AppError.js";
import { parseCorpoTextoJson } from "../utils/lead.helper.js";

const publicLeadsRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  app.addContentTypeParser("text/plain", { parseAs: "string" }, (_request, corpo, done) => {
    try {
      done(null, parseCorpoTextoJson(corpo as string));
    } catch {
      done(new AppError(messages.crm.erro.corpoInvalido, 400), undefined);
    }
  });

  app.post(PUBLIC_LEADS_ROUTES.MOTOBOYS, PublicLeadsController.receberMotoboy);
  app.post(PUBLIC_LEADS_ROUTES.CLIENTES, PublicLeadsController.receberCliente);
};

export default publicLeadsRoutes;
