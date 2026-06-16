import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { env } from "../config/env";
import { logger } from "../config/logger";
import { AppError, ValidationError } from "../utils/errors";

export function notFound(req: Request, _res: Response, next: NextFunction) {
  next(new AppError(`Ruta no encontrada: ${req.method} ${req.originalUrl}`, 404, "ROUTE_NOT_FOUND"));
}

export function errorHandler(error: unknown, req: Request, res: Response, _next: NextFunction) {
  if (error instanceof ZodError) {
    const validation = new ValidationError("Validacion fallida", error.flatten());
    return res.status(validation.statusCode).json({
      status: "error",
      code: validation.code,
      message: validation.message,
      details: validation.details,
    });
  }

  if (error instanceof AppError) {
    return res.status(error.statusCode).json({
      status: "error",
      code: error.code,
      message: error.message,
      details: error.details,
    });
  }

  logger.error({ error, path: req.originalUrl, method: req.method }, "Error inesperado");
  return res.status(500).json({
    status: "error",
    code: "INTERNAL_SERVER_ERROR",
    message: env.NODE_ENV === "production" ? "Error interno" : String((error as Error)?.message ?? error),
  });
}
