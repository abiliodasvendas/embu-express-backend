import { Logtail } from "@logtail/node";
import { LogtailStream } from "@logtail/pino";
import pino from "pino";
import { env } from "./env.js";

// Usar pino-pretty em desenvolvimento para logs formatados
const isDevelopment = env.NODE_ENV !== 'production';

// Configuração base do logger
const baseConfig: pino.LoggerOptions = {
  level: env.LOG_LEVEL || "info",
  
  // Redação de dados sensíveis para logs
  redact: {
    paths: [
      "email", 
      "password", 
      "senha", 
      "cpf", 
      "authorization", 
      "Authorization", 
      "headers.authorization",
      "access_token",
      "refresh_token",
      "*.password",
      "*.senha"
    ],
    remove: true
  },
};

function getLoggerConfig(): pino.LoggerOptions {
  if (isDevelopment) {
    // DESENVOLVIMENTO: Pretty print
    return {
      ...baseConfig,
      transport: {
        target: 'pino-pretty',
        options: { 
          colorize: true,
          translateTime: 'HH:MM:ss.l',
          ignore: 'pid,hostname'
        }
      }
    };
  }

  // FALLBACK: JSON puro
  return {
    ...baseConfig,
    formatters: {
      level: (label) => {
        return { level: label.toUpperCase() };
      },
    },
  };
}

const loggerConfig = getLoggerConfig();

const logtail =
  !isDevelopment && env.LOGTAIL_TOKEN && env.LOGTAIL_ENDPOINT
    ? new Logtail(env.LOGTAIL_TOKEN, { endpoint: env.LOGTAIL_ENDPOINT, captureStackContext: false })
    : null;

// A Vercel congela a função após a resposta, então o envio roda no próprio processo
// (sem worker do pino) e depende de enviarLogsPendentes() ao fim de cada requisição.
function criarLogger(): pino.Logger {
  if (!logtail) return pino(loggerConfig);

  const level = loggerConfig.level as pino.Level;
  return pino(
    loggerConfig,
    pino.multistream([
      { level, stream: process.stdout },
      { level, stream: new LogtailStream(logtail) },
    ])
  );
}

const logger = criarLogger();

export async function enviarLogsPendentes(): Promise<void> {
  await logtail?.flush();
}

// Exportar tanto a instância quanto a configuração
export { logger, loggerConfig };
