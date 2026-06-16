import bcrypt from "bcryptjs";
import { Router } from "express";
import { z } from "zod";
import { requireAuth, requirePermission } from "../../middlewares/auth";
import { validate } from "../../middlewares/validate";
import { UserModel } from "../../models";
import { asyncHandler } from "../../utils/async-handler";
import { ConflictError, NotFoundError } from "../../utils/errors";
import { created, noContent, ok } from "../../utils/response";
import { publicUser, toPlain } from "../../utils/sanitize";
import { buildTenantFilter } from "../tenancy/tenant-scope";
import { audit } from "../audit/audit.service";

const router = Router();
const userBody = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(8).optional(),
  role: z.enum(["admin", "supervisor", "cajero"]),
  shift: z.string().optional(),
  status: z.enum(["active", "inactive", "locked"]).default("active"),
});

router.use(requireAuth);

router.get(
  "/",
  requirePermission("users:read"),
  asyncHandler(async (req, res) => {
    const users = await UserModel.find(buildTenantFilter(req.auth!, { deletedAt: { $exists: false } })).sort({ name: 1 });
    return ok(res, users.map((user) => publicUser(toPlain(user))));
  }),
);

router.post(
  "/",
  requirePermission("users:write"),
  validate(z.object({ body: userBody.extend({ password: z.string().min(8) }) })),
  asyncHandler(async (req, res) => {
    const exists = await UserModel.findOne({ email: req.body.email.toLowerCase() });
    if (exists) throw new ConflictError("Ya existe un usuario con ese email");
    const passwordHash = await bcrypt.hash(req.body.password, 12);
    const user = await UserModel.create({
      tenantId: req.auth!.tenantId,
      name: req.body.name,
      email: req.body.email,
      passwordHash,
      role: req.body.role,
      shift: req.body.shift,
      status: req.body.status,
      createdBy: req.auth!.userId,
    });
    await audit(req, { action: "user.create", entity: "User", entityId: user.id, payload: { email: req.body.email, role: req.body.role } });
    return created(res, publicUser(toPlain(user)));
  }),
);

router.patch(
  "/:id",
  requirePermission("users:write"),
  validate(z.object({ body: userBody.partial() })),
  asyncHandler(async (req, res) => {
    const update = { ...req.body, updatedBy: req.auth!.userId };
    if (req.body.password) {
      update.passwordHash = await bcrypt.hash(req.body.password, 12);
      delete update.password;
    }
    const user = await UserModel.findOneAndUpdate(buildTenantFilter(req.auth!, { _id: req.params.id }), update, { new: true, runValidators: true });
    if (!user) throw new NotFoundError("Usuario no encontrado");
    await audit(req, { action: "user.update", entity: "User", entityId: user.id, payload: { role: req.body.role, status: req.body.status } });
    return ok(res, publicUser(toPlain(user)));
  }),
);

router.delete(
  "/:id",
  requirePermission("users:write"),
  asyncHandler(async (req, res) => {
    const user = await UserModel.findOneAndUpdate(buildTenantFilter(req.auth!, { _id: req.params.id }), { deletedAt: new Date(), updatedBy: req.auth!.userId });
    if (!user) throw new NotFoundError("Usuario no encontrado");
    await audit(req, { action: "user.soft_delete", entity: "User", entityId: user.id });
    return noContent(res);
  }),
);

export { router as usersRouter };
