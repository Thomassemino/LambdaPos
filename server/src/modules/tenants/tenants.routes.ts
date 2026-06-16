import bcrypt from "bcryptjs";
import { Router } from "express";
import { z } from "zod";
import { requireAuth, requirePermission } from "../../middlewares/auth";
import { validate } from "../../middlewares/validate";
import { SettingsModel, TenantModel, UserModel } from "../../models";
import { audit } from "../audit/audit.service";
import { asyncHandler } from "../../utils/async-handler";
import { ConflictError, NotFoundError } from "../../utils/errors";
import { created, ok } from "../../utils/response";

const router = Router();

const tenantBody = z.object({
  name: z.string().min(2),
  legalName: z.string().optional(),
  cuit: z.string().optional(),
  fiscalCondition: z.string().default("monotributista"),
  address: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().email().optional(),
  plan: z.enum(["demo", "starter", "pro"]).default("demo"),
});

router.use(requireAuth);

router.get(
  "/",
  requirePermission("tenants:read"),
  asyncHandler(async (_req, res) => {
    const tenants = await TenantModel.aggregate([
      { $sort: { createdAt: -1 } },
      {
        $lookup: {
          from: "users",
          localField: "_id",
          foreignField: "tenantId",
          as: "users",
        },
      },
      {
        $project: {
          name: 1,
          legalName: 1,
          cuit: 1,
          fiscalCondition: 1,
          status: 1,
          plan: 1,
          createdAt: 1,
          usersCount: { $size: "$users" },
        },
      },
    ]);
    return ok(res, tenants);
  }),
);

router.post(
  "/",
  requirePermission("tenants:write"),
  validate(z.object({ body: tenantBody })),
  asyncHandler(async (req, res) => {
    const tenant = await TenantModel.create(req.body);
    await SettingsModel.create({
      tenantId: tenant._id,
      businessName: tenant.get("name"),
      legalName: tenant.get("legalName"),
      cuit: tenant.get("cuit"),
      fiscalCondition: tenant.get("fiscalCondition"),
      enabledPaymentMethods: ["cash", "transfer", "qr_manual", "mercado_pago_manual", "debit_credit_manual", "current_account"],
      futureFiscalConfig: {
        enabled: false,
        todo: "Integrar ARCA/AFIP, factura A/B/C, ticket fiscal, nota de credito y cierre Z fiscal.",
      },
    });
    await audit(req, { action: "tenant.create", entity: "Tenant", entityId: tenant.id, payload: req.body });
    return created(res, tenant);
  }),
);

router.get(
  "/:id",
  requirePermission("tenants:read"),
  asyncHandler(async (req, res) => {
    const tenant = await TenantModel.findById(req.params.id);
    if (!tenant) throw new NotFoundError("Tenant no encontrado");
    const usersCount = await UserModel.countDocuments({ tenantId: tenant._id, deletedAt: { $exists: false } });
    return ok(res, { ...tenant.toJSON(), usersCount });
  }),
);

router.patch(
  "/:id",
  requirePermission("tenants:write"),
  validate(z.object({ body: tenantBody.partial() })),
  asyncHandler(async (req, res) => {
    const tenant = await TenantModel.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!tenant) throw new NotFoundError("Tenant no encontrado");
    await audit(req, { action: "tenant.update", entity: "Tenant", entityId: tenant.id, payload: req.body });
    return ok(res, tenant);
  }),
);

router.patch(
  "/:id/status",
  requirePermission("tenants:write"),
  validate(z.object({ body: z.object({ status: z.enum(["active", "inactive", "suspended"]) }) })),
  asyncHandler(async (req, res) => {
    const tenant = await TenantModel.findByIdAndUpdate(req.params.id, { status: req.body.status }, { new: true });
    if (!tenant) throw new NotFoundError("Tenant no encontrado");
    await audit(req, { action: "tenant.status", entity: "Tenant", entityId: tenant.id, payload: req.body });
    return ok(res, tenant);
  }),
);

router.post(
  "/:id/admin-user",
  requirePermission("tenants:write"),
  validate(
    z.object({
      body: z.object({
        name: z.string().min(2),
        email: z.string().email(),
        password: z.string().min(8),
      }),
    }),
  ),
  asyncHandler(async (req, res) => {
    const tenant = await TenantModel.findById(req.params.id);
    if (!tenant) throw new NotFoundError("Tenant no encontrado");
    const exists = await UserModel.findOne({ email: req.body.email.toLowerCase() });
    if (exists) throw new ConflictError("Ya existe un usuario con ese email");
    const passwordHash = await bcrypt.hash(req.body.password, 12);
    const user = await UserModel.create({
      tenantId: tenant._id,
      name: req.body.name,
      email: req.body.email,
      passwordHash,
      role: "admin",
      createdBy: req.auth?.userId,
    });
    await audit(req, { action: "tenant.admin_user.create", entity: "User", entityId: user.id, payload: { tenantId: tenant.id, email: req.body.email } });
    return created(res, user);
  }),
);

export { router as tenantsRouter };
