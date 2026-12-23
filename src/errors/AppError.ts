export type ContextoErro = Record<string, string | number | boolean | null | undefined>;

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly isOperational: boolean;
  public readonly contexto?: ContextoErro;

  constructor(message: string, statusCode = 400, contexto?: ContextoErro) {
    super(message);
    Object.setPrototypeOf(this, new.target.prototype);

    this.statusCode = statusCode;
    this.isOperational = true;
    this.contexto = contexto;
    this.name = "AppError";

    Error.captureStackTrace(this);
  }
}
