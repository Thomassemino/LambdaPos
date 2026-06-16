import bcrypt from "bcryptjs";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { env } from "../../config/env";
import { AuditLogModel, RefreshTokenModel, TenantModel, UserModel } from "../../models";
import { requireAuth } from "../../middlewares/auth";
import { validate } from "../../middlewares/validate";
import { asyncHandler } from "../../utils/async-handler";
import { UnauthorizedError } from "../../utils/errors";
import { ok } from "../../utils/response";
import { publicUser, toPlain } from "../../utils/sanitize";
import { rolePermissions } from "./permissions";
import { hashToken, refreshExpiryDate, signAccessToken, signRefreshToken, verifyRefreshToken } from "./tokens";
import { loginSchema, refreshSchema } from "./auth.schemas";

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.NODE_ENV === "test" ? 1_000 : 10,
  standardHeaders: true,
  legacyHeaders: false,
});

router.post(
  "/login",
  authLimiter,
  validate(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body as z.infer<typeof loginSchema>["body"];
    const user = await UserModel.findOne({ email: email.toLowerCase(), deletedAt: { $exists: false } });
    if (!user) throw new UnauthorizedError("Credenciales invalidas");
    if (user.get("status") !== "active") throw new UnauthorizedError("Usuario inactivo o bloqueado");

    const validPassword = await bcrypt.compare(password, String(user.get("passwordHash")));
    if (!validPassword) throw new UnauthorizedError("Credenciales invalidas");

    const tenantId = user.get("tenantId")?.toString();
    if (tenantId) {
      const tenant = await TenantModel.findById(tenantId);
      if (!tenant || tenant.get("status") !== "active") throw new UnauthorizedError("Tenant inactivo");
    }

    const role = user.get("role");
    const permissions = rolePermissions[role as keyof typeof rolePermissions] ?? [];
    const accessToken = signAccessToken({
      sub: user.id,
      tenantId,
      role,
      permissions,
      email: String(user.get("email")),
    });
    const refreshToken = signRefreshToken({ sub: user.id, tenantId, role, email: String(user.get("email")) });

    await RefreshTokenModel.create({
      userId: user._id,
      tenantId: user.get("tenantId"),
      tokenHash: hashToken(refreshToken),
      expiresAt: refreshExpiryDate(),
      ip: req.ip,
      userAgent: req.header("user-agent"),
    });
    await UserModel.findByIdAndUpdate(user.id, { lastLoginAt: new Date() });
    await AuditLogModel.create({
      tenantId: user.get("tenantId"),
      userId: user._id,
      action: "auth.login",
      entity: "User",
      entityId: user.id,
      ip: req.ip,
      userAgent: req.header("user-agent"),
    });

    return ok(res, {
      accessToken,
      refreshToken,
      user: publicUser(toPlain(user)),
      permissions,
    });
  }),
);

router.post(
  "/refresh",
  validate(refreshSchema),
  asyncHandler(async (req, res) => {
    const { refreshToken } = req.body as z.infer<typeof refreshSchema>["body"];
    const payload = verifyRefreshToken(refreshToken);
    const existing = await RefreshTokenModel.findOne({ tokenHash: hashToken(refreshToken), revokedAt: { $exists: false } });
    if (!existing || existing.get("expiresAt") < new Date()) throw new UnauthorizedError("Refresh token invalido");

    const user = await UserModel.findById(payload.sub);
    if (!user || user.get("status") !== "active") throw new UnauthorizedError("Usuario invalido");

    const role = user.get("role");
    const tenantId = user.get("tenantId")?.toString();
    const permissions = rolePermissions[role as keyof typeof rolePermissions] ?? [];
    const accessToken = signAccessToken({ sub: user.id, tenantId, role, permissions, email: String(user.get("email")) });
    const newRefreshToken = signRefreshToken({ sub: user.id, tenantId, role, email: String(user.get("email")) });

    existing.set("revokedAt", new Date());
    await existing.save();
    await RefreshTokenModel.create({
      userId: user._id,
      tenantId: user.get("tenantId"),
      tokenHash: hashToken(newRefreshToken),
      expiresAt: refreshExpiryDate(),
      rotatedFrom: existing._id,
      ip: req.ip,
      userAgent: req.header("user-agent"),
    });

    return ok(res, { accessToken, refreshToken: newRefreshToken, user: publicUser(toPlain(user)), permissions });
  }),
);

router.post(
  "/logout",
  requireAuth,
  asyncHandler(async (req, res) => {
    const schema = z.object({ refreshToken: z.string().optional() });
    const { refreshToken } = schema.parse(req.body ?? {});
    if (refreshToken) {
      await RefreshTokenModel.findOneAndUpdate({ tokenHash: hashToken(refreshToken) }, { revokedAt: new Date() });
    }
    await AuditLogModel.create({
      tenantId: req.auth?.tenantId,
      userId: req.auth?.userId,
      action: "auth.logout",
      entity: "User",
      entityId: req.auth?.userId,
      ip: req.ip,
      userAgent: req.header("user-agent"),
    });
    return ok(res, { loggedOut: true });
  }),
);

router.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await UserModel.findById(req.auth!.userId);
    if (!user) throw new UnauthorizedError("Usuario inexistente");
    return ok(res, { user: publicUser(toPlain(user)), permissions: req.auth!.permissions });
  }),
);

export { router as authRouter };
