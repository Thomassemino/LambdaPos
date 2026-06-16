import { Router } from "express";
import { z } from "zod";
import { requireAuth, requirePermission } from "../../middlewares/auth";
import { validate } from "../../middlewares/validate";
import { CashMovementModel, CashSessionModel, SaleModel } from "../../models";
import { audit } from "../audit/audit.service";
import { buildTenantFilter } from "../tenancy/tenant-scope";
import { asyncHandler } from "../../utils/async-handler";
import { ConflictError, NotFoundError } from "../../utils/errors";
import { created, ok } from "../../utils/response";

const router = Router();
router.use(requireAuth);

router.post(
  "/cash-sessions/open",
  requirePermission("cash:open"),
  validate(z.object({ body: z.object({ openingAmount: z.number().nonnegative(), notes: z.string().optional() }) })),
  asyncHandler(async (req, res) => {
    const existing = await CashSessionModel.findOne(buildTenantFilter(req.auth!, { status: "open" }));
    if (existing) throw new ConflictError("Ya hay una caja abierta para este tenant");
    const session = await CashSessionModel.create({
      tenantId: req.auth!.tenantId,
      openedBy: req.auth!.userId,
      openingAmount: req.body.openingAmount,
      expectedByPaymentMethod: { cash: req.body.openingAmount },
      notes: req.body.notes,
    });
    await audit(req, { action: "cash_session.open", entity: "CashSession", entityId: session.id, payload: req.body });
    return created(res, session);
  }),
);

router.get(
  "/cash-sessions/current",
  requirePermission("sales:create"),
  asyncHandler(async (req, res) => {
    const session = await CashSessionModel.findOne(buildTenantFilter(req.auth!, { status: "open" })).sort({ openedAt: -1 });
    return ok(res, session);
  }),
);

router.post(
  "/cash-sessions/:id/movements",
  requirePermission("cash:movement"),
  validate(z.object({ body: z.object({ type: z.enum(["withdrawal", "expense", "addition"]), amount: z.number().positive(), paymentMethod: z.string().default("cash"), reason: z.string().min(2) }) })),
  asyncHandler(async (req, res) => {
    const session = await CashSessionModel.findOne(buildTenantFilter(req.auth!, { _id: req.params.id, status: "open" }));
    if (!session) throw new NotFoundError("Caja abierta no encontrada");
    const movement = await CashMovementModel.create({
      tenantId: req.auth!.tenantId,
      cashSessionId: session._id,
      type: req.body.type,
      amount: req.body.amount,
      paymentMethod: req.body.paymentMethod,
      reason: req.body.reason,
      userId: req.auth!.userId,
    });
    await audit(req, { action: `cash_movement.${req.body.type}`, entity: "CashMovement", entityId: movement.id, payload: req.body });
    return created(res, movement);
  }),
);

router.post(
  "/cash-sessions/:id/close",
  requirePermission("cash:close"),
  validate(z.object({ body: z.object({ countedByPaymentMethod: z.record(z.number().nonnegative()), notes: z.string().optional() }) })),
  asyncHandler(async (req, res) => {
    const session = await CashSessionModel.findOne(buildTenantFilter(req.auth!, { _id: req.params.id, status: "open" }));
    if (!session) throw new NotFoundError("Caja abierta no encontrada");

    const [sales, movements] = await Promise.all([
      SaleModel.find(buildTenantFilter(req.auth!, { cashSessionId: session._id, status: { $ne: "refunded" } })).lean(),
      CashMovementModel.find(buildTenantFilter(req.auth!, { cashSessionId: session._id })).lean(),
    ]);

    const expected = new Map<string, number>([["cash", Number(session.get("openingAmount"))]]);
    for (const sale of sales) {
      for (const payment of sale.payments ?? []) {
        expected.set(payment.method, (expected.get(payment.method) ?? 0) + payment.amount);
      }
    }
    for (const movement of movements) {
      const sign = movement.type === "addition" ? 1 : -1;
      expected.set(movement.paymentMethod, (expected.get(movement.paymentMethod) ?? 0) + sign * movement.amount);
    }
    const countedCash = Number(req.body.countedByPaymentMethod.cash ?? 0);
    const expectedCash = Number(expected.get("cash") ?? 0);
    session.set("expectedByPaymentMethod", Object.fromEntries(expected));
    session.set("countedByPaymentMethod", req.body.countedByPaymentMethod);
    session.set("cashDifference", countedCash - expectedCash);
    session.set("status", "closed");
    session.set("closedBy", req.auth!.userId);
    session.set("closedAt", new Date());
    session.set("notes", req.body.notes);
    await session.save();
    await audit(req, { action: "cash_session.close", entity: "CashSession", entityId: session.id, payload: { countedByPaymentMethod: req.body.countedByPaymentMethod } });
    return ok(res, session);
  }),
);

router.get(
  "/cash-sessions",
  requirePermission("cash:close"),
  asyncHandler(async (req, res) => ok(res, await CashSessionModel.find(buildTenantFilter(req.auth!, {})).sort({ openedAt: -1 }).limit(100))),
);

router.get(
  "/cash-sessions/:id",
  requirePermission("cash:close"),
  asyncHandler(async (req, res) => {
    const session = await CashSessionModel.findOne(buildTenantFilter(req.auth!, { _id: req.params.id }));
    if (!session) throw new NotFoundError("Caja no encontrada");
    return ok(res, session);
  }),
);

export { router as cashRouter };
