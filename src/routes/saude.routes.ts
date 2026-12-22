import { FastifyInstance, FastifyPluginAsync } from "fastify";
import { SAUDE_RESPOSTA } from "../constants/saude.enum.js";

const saudeRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  app.get("/", async () => ({
    status: SAUDE_RESPOSTA.STATUS,
    service: SAUDE_RESPOSTA.SERVICO,
    timestamp: new Date().toISOString(),
  }));
};

export default saudeRoutes;
