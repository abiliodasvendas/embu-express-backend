import { FastifyInstance, FastifyPluginAsync } from "fastify";
import { PERMISSIONS } from "../constants/permissions.enum.js";
import { verifyPermissao } from "../middlewares/auth.middleware.js";
import { FinanceiroController } from "../controllers/financeiro.controller.js";

const financeiroRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
    // FINANCEIRO.VER_MEU fica de fora: quem consulta o próprio extrato já é liberado pelo acesso ao próprio cadastro.
    app.get("/extrato-mensal/:usuarioId", {
        preHandler: [verifyPermissao([PERMISSIONS.FINANCEIRO.EXTRATO, PERMISSIONS.USUARIOS.VER])]
    }, FinanceiroController.getExtrato);

    app.post("/pagar/:usuarioId", {
        preHandler: [verifyPermissao(PERMISSIONS.FINANCEIRO.PAGAR)]
    }, FinanceiroController.pagar);

    app.post("/confirmar-adiantamento/:usuarioId", {
        preHandler: [verifyPermissao(PERMISSIONS.FINANCEIRO.PAGAR)]
    }, FinanceiroController.confirmarAdiantamento);

    app.post("/dispensar-adiantamento/:usuarioId", {
        preHandler: [verifyPermissao(PERMISSIONS.FINANCEIRO.PAGAR)]
    }, FinanceiroController.dispensarAdiantamento);

    app.delete("/desconfirmar-adiantamento/:usuarioId", {
        preHandler: [verifyPermissao(PERMISSIONS.FINANCEIRO.PAGAR)]
    }, FinanceiroController.desconfirmarAdiantamento);

    app.delete("/desfazer-pagamento/:usuarioId", {
        preHandler: [verifyPermissao(PERMISSIONS.FINANCEIRO.PAGAR)]
    }, FinanceiroController.desfazerPagamento);

    app.get("/status-geral", {
        preHandler: [verifyPermissao(PERMISSIONS.FINANCEIRO.EXTRATO)]
    }, FinanceiroController.getStatusGeral);

    app.get("/dashboard-lote", {
        preHandler: [verifyPermissao(PERMISSIONS.FINANCEIRO.EXTRATO)]
    }, FinanceiroController.getDashboardLote);
};

export default financeiroRoutes;
