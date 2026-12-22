import fastifyCors from "@fastify/cors";
import Fastify, { FastifyInstance } from "fastify";
import { logger } from "./config/logger.js";
import { SAUDE_ROUTES } from "./constants/saude.enum.js";
import { globalErrorHandler } from "./errors/errorHandler.js";
import routes from "./routes/index.js";
import { AuthenticatedRequest } from "./types/request.type.js";
import { limparUrl } from "./utils/url.helper.js";

export async function createApp(): Promise<FastifyInstance> {
  try {
    const app = Fastify({
      loggerInstance: logger as any,
      disableRequestLogging: true,
    }) as FastifyInstance;

    // Logs de requisição simplificados (estilo Morgan)
    app.addHook("onResponse", (request, reply, done) => {
      if (request.method === "OPTIONS" || request.url === SAUDE_ROUTES.HEALTH) return done();
      const { method } = request;
      const { statusCode } = reply;
      const url = limparUrl(request.url);
      request.log.info(
        {
          method,
          url,
          statusCode,
          duracaoMs: Math.round(reply.elapsedTime),
          userId: (request as Partial<AuthenticatedRequest>).user?.id,
        },
        `${method} ${url} - ${statusCode}`
      );
      done();
    });

    // HACK: Evita erro de 'Unsupported Media Type' e 'Body cannot be empty' no ambiente Vercel/Serverless
    app.addHook("onRequest", (request, reply, done) => {
      // 1. Para requisições que explicitamente não possuem corpo (content-length = 0),
      // removemos os headers para evitar que o Fastify tente fazer o parse e falhe.
      if (request.headers["content-length"] === "0") {
        delete request.headers["content-length"];
        delete request.headers["content-type"];
      }

      // 2. Para métodos que por definição não enviam corpo, removemos qualquer traço de payload
      const methodsWithoutBody = ["GET", "DELETE", "HEAD", "OPTIONS"];
      if (methodsWithoutBody.includes(request.method.toUpperCase())) {
        delete request.headers["content-length"];
        delete request.headers["transfer-encoding"];
        delete request.headers["content-type"];
      }
      
      done();
    });

    // Global Error Handler
    app.setErrorHandler(globalErrorHandler);

    // Configuração de CORS
    const envOrigins = process.env.ALLOWED_ORIGINS
      ? process.env.ALLOWED_ORIGINS.split(",").map((origin) => origin.trim())
      : [];

    const defaultOrigins = [
      "http://localhost:5173",
      "http://localhost:8080",
      "https://embu-express.vercel.app",
      "https://dev-embu-express.vercel.app",
      "https://localhost",
      "capacitor://localhost",
      "http://localhost",
      "https://embuexpress.com.br",
      "https://www.embuexpress.com.br"
    ];

    const allowedOrigins = Array.from(new Set([...envOrigins, ...defaultOrigins]));

    await app.register(fastifyCors, {
      origin: (origin, callback) => {
        // Permitir requisições sem origin (mobile apps, Postman, etc)
        if (!origin) return callback(null, true);

        // Verificar se a origin está na lista de permitidas ou se "*" foi definido
        if (allowedOrigins.includes(origin) || allowedOrigins.includes("*")) {
          callback(null, true);
        } else {
          // Em produção, rejeitar origens não permitidas
          if (process.env.NODE_ENV === "production") {
            callback(null, false);
          } else {
            // Em desenvolvimento, permitir qualquer origem
            callback(null, true);
          }
        }
      },
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
    });

    // Registrar rotas
    await app.register(routes);

    await app.ready();

    return app;
  } catch (error) {
    console.error("[createApp] Erro ao criar aplicação Fastify:", error);
    throw error;
  }
}

// Export default to satisfy Vercel builder if it mistakenly treats this as an entry point
export default async function (req: any, res: any) {
  const app = await createApp();
  await app.ready();
  app.server.emit('request', req, res);
}

