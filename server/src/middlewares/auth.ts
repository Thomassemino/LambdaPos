import type { NextFunction, Request, Response } from "express";
import { ForbiddenError, UnauthorizedError } from "../utils/errors";
import { roleHasPermission, type Permission } from "../modules/auth/permissions";
import { verifyAccessToken } from "../modules/auth/tokens";

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.header("authorization");
  const token = header?.startsWith("Bearer ") ? header.slice("Bearer ".length) : undefined;
  if (!token) return next(new UnauthorizedError("Token requerido"));

  try {
    const payload = verifyAccessToken(token);
    req.auth = {
      userId: payload.sub,
      tenantId: payload.tenantId,
      role: payload.role,
      permissions: payload.permissions,
      email: payload.email,
    };
    return next();
  } catch (_error) {
    return next(new UnauthorizedError("Token invalido"));
  }
}

export function requirePermission(permission: Permission) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) return next(new UnauthorizedError("Autenticacion requerida"));
    if (!roleHasPermission(req.auth.role, permission)) {
      return next(new ForbiddenError(`Permiso requerido: ${permission}`));
    }
    return next();
  };
}

export function requireAnyPermission(...permissions: Permission[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) return next(new UnauthorizedError("Autenticacion requerida"));
    const allowed = permissions.some((permission) => roleHasPermission(req.auth!.role, permission));
    if (!allowed) return next(new ForbiddenError(`Permisos requeridos: ${permissions.join(", ")}`));
    return next();
  };
}
