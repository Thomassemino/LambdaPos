import { Router } from "express";
import { z } from "zod";
import { requireAuth, requirePermission } from "../../middlewares/auth";
import { validate } from "../../middlewares/validate";
import { CustomerAccountMovementModel, CustomerModel } from "../../models";
import { audit } from "../audit/audit.service";
import { buildTenantFilter } from "../tenancy/tenant-scope";
import { asyncHandler } from "../../utils/async-handler";
import { NotFoundError, ValidationError } from "../../utils/errors";
import { created, noContent, ok } from "../../utils/response";

const router = Router();
router.use(requireAuth);

const customerBody = z.object({
  name: z.string().min(2),
  phone: z.string().optional(),
  email: z.string().email().optional(),
  document: z.string().optional(),
  fiscalData: z.record(z.unknown()).optional(),
  creditLimit: z.number().nonnegative().default(0),
  tags: z.array(z.string()).default([]),
  active: z.boolean().default(true),
});

router.get(
  "/customers",
  requirePermission("customers:read"),
  asyncHandler(async (req, res) => {
    const q = String(req.query.q ?? "").trim();
    const filter: Record<string, unknown> = { deletedAt: { $exists: false } };
    if (q) filter.$or = [{ name: new RegExp(q, "i") }, { phone: new RegExp(q, "i") }, { document: new RegExp(q, "i") }];
    return ok(res, await CustomerModel.find(buildTenantFilter(req.auth!, filter)).sort({ name: 1 }));
  }),
);

router.post(
  "/customers",
  requirePermission("customers:write"),
  validate(z.object({ body: customerBody })),
  asyncHandler(async (req, res) => {
    const customer = await CustomerModel.create({ ...req.body, tenantId: req.auth!.tenantId, createdBy: req.auth!.userId });
    await audit(req, { action: "customer.create", entity: "Customer", entityId: customer.id, payload: req.body });
    return created(res, customer);
  }),
);

router.patch(
  "/customers/:id",
  requirePermission("customers:write"),
  validate(z.object({ body: customerBody.partial() })),
  asyncHandler(async (req, res) => {
    const customer = await CustomerModel.findOneAndUpdate(buildTenantFilter(req.auth!, { _id: req.params.id }), { ...req.body, updatedBy: req.auth!.userId }, { new: true, runValidators: true });
    if (!customer) throw new NotFoundError("Cliente no encontrado");
    await audit(req, { action: "customer.update", entity: "Customer", entityId: customer.id, payload: req.body });
    return ok(res, customer);
  }),
);

router.delete(
  "/customers/:id",
  requirePermission("customers:write"),
  asyncHandler(async (req, res) => {
    const customer = await CustomerModel.findOneAndUpdate(buildTenantFilter(req.auth!, { _id: req.params.id }), { deletedAt: new Date(), updatedBy: req.auth!.userId });
    if (!customer) throw new NotFoundError("Cliente no encontrado");
    await audit(req, { action: "customer.soft_delete", entity: "Customer", entityId: customer.id });
    return noContent(res);
  }),
);

router.get(
  "/current-account/customers/:customerId",
  requirePermission("customers:read"),
  asyncHandler(async (req, res) => {
    const customer = await CustomerModel.findOne(buildTenantFilter(req.auth!, { _id: req.params.customerId }));
    if (!customer) throw new NotFoundError("Cliente no encontrado");
    const movements = await CustomerAccountMovementModel.find(buildTenantFilter(req.auth!, { customerId: customer._id })).sort({ createdAt: -1 });
    return ok(res, { customer, movements });
  }),
);

router.post(
  "/current-account/customers/:customerId/payments",
  requirePermission("customers:write"),
  validate(z.object({ body: z.object({ amount: z.number().positive(), notes: z.string().optional() }) })),
  asyncHandler(async (req, res) => {
    const customer = await CustomerModel.findOne(buildTenantFilter(req.auth!, { _id: req.params.customerId }));
    if (!customer) throw new NotFoundError("Cliente no encontrado");
    const currentBalance = Number(customer.get("currentBalance"));
    if (req.body.amount > currentBalance) throw new ValidationError("El pago no puede superar la deuda actual");
    const balanceAfter = currentBalance - req.body.amount;
    customer.set("currentBalance", balanceAfter);
    await customer.save();
    const movement = await CustomerAccountMovementModel.create({
      tenantId: req.auth!.tenantId,
      customerId: customer._id,
      type: "payment",
      amount: -req.body.amount,
      balanceAfter,
      userId: req.auth!.userId,
      notes: req.body.notes,
    });
    await audit(req, { action: "current_account.payment", entity: "Customer", entityId: customer.id, payload: req.body });
    return created(res, movement);
  }),
);

router.get(
  "/current-account/movements",
  requirePermission("customers:read"),
  asyncHandler(async (req, res) => ok(res, await CustomerAccountMovementModel.find(buildTenantFilter(req.auth!, {})).sort({ createdAt: -1 }).limit(200))),
);

export { router as customersRouter };
