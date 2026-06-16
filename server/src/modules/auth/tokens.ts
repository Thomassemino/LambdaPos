import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { env } from "../../config/env";
import type { Permission, Role } from "./permissions";

export type AccessTokenPayload = {
  sub: string;
  tenantId?: string;
  role: Role;
  permissions: Permission[];
  email: string;
};

export function signAccessToken(payload: AccessTokenPayload) {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, { expiresIn: env.ACCESS_TOKEN_TTL as any });
}

export function signRefreshToken(payload: Pick<AccessTokenPayload, "sub" | "tenantId" | "role" | "email">) {
  return jwt.sign(payload, env.JWT_REFRESH_SECRET, { expiresIn: `${env.REFRESH_TOKEN_TTL_DAYS}d` as any });
}

export function verifyAccessToken(token: string) {
  return jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
}

export function verifyRefreshToken(token: string) {
  return jwt.verify(token, env.JWT_REFRESH_SECRET) as Pick<AccessTokenPayload, "sub" | "tenantId" | "role" | "email">;
}

export function hashToken(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function refreshExpiryDate() {
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + env.REFRESH_TOKEN_TTL_DAYS);
  return expiresAt;
}
