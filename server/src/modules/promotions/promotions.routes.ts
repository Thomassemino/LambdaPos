import { Router } from "express";
import { z } from "zod";
import { requireAuth, requirePermission } from "../../middlewares/auth";
import { validate } from "../../middlewares/validate";
import { PromotionModel } from "../../models";
import { audit } from "../audit/audit.service";
import { buildTenantFilter } from "../tenancy/tenant-scope";
import { calculateSaleTotals, type SaleProductSnapshot } from "../sales/sales.rules";
import { asyncHandler } from "../../utils/async-handler";
import { NotFoundError } from "../../utils/errors";
import { created, noContent, ok } from "../../utils/response";

const router = Router();
router.use(requireAuth);

const promotionBody = z.object({
  name: z.string().min(2),
  description: z.string().optional(),
  type: z.enum(["percentage", "fixed_amount", "two_for_one", "combo", "category", "category_percentage", "payment_method"]),
  discountValue: z.number().nonnegative(),
  scope: z.string().optional(),
  productIds: z.array(z.string()).default([]),
  categoryIds: z.array(z.string()).default([]),
  paymentMethods: z.array(z.string()).default([]),
  startsAt: z.coerce.date().optional(),
  endsAt: z.coerce.date().optional(),
  active: z.boolean().default(true),
  priority: z.number().int().default(100),
  minMargin: z.number().optional(),
  usageLimit: z.number().optional(),
  stackable: z.boolean().default(false),
});

router.get(
  "/promotions",
  requirePermission("promotions:read"),
  asyncHandler(async (req, res) => ok(res, await PromotionModel.find(buildTenantFilter(req.auth!, { deletedAt: { $exists: false } })).sort({ priority: 1 }))),
);

router.post(
  "/promotions",
  requirePermission("promotions:write"),
  validate(z.object({ body: promotionBody })),
  asyncHandler(async (req, res) => {
    const promotion = await PromotionModel.create({ ...req.body, tenantId: req.auth!.tenantId, createdBy: req.auth!.userId });
    await audit(req, { action: "promotion.create", entity: "Promotion", entityId: promotion.id, payload: req.body });
    return created(res, promotion);
  }),
);

router.patch(
  "/promotions/:id",
  requirePermission("promotions:write"),
  validate(z.object({ body: promotionBody.partial() })),
  asyncHandler(async (req, res) => {
    const promotion = await PromotionModel.findOneAndUpdate(buildTenantFilter(req.auth!, { _id: req.params.id }), { ...req.body, updatedBy: req.auth!.userId }, { new: true, runValidators: true });
    if (!promotion) throw new NotFoundError("Promocion no encontrada");
    await audit(req, { action: "promotion.update", entity: "Promotion", entityId: promotion.id, payload: req.body });
    return ok(res, promotion);
  }),
);

router.delete(
  "/promotions/:id",
  requirePermission("promotions:write"),
  asyncHandler(async (req, res) => {
    const promotion = await PromotionModel.findOneAndUpdate(buildTenantFilter(req.auth!, { _id: req.params.id }), { deletedAt: new Date(), updatedBy: req.auth!.userId });
    if (!promotion) throw new NotFoundError("Promocion no encontrada");
    await audit(req, { action: "promotion.soft_delete", entity: "Promotion", entityId: promotion.id });
    return noContent(res);
  }),
);

router.post(
  "/promotions/simulate",
  requirePermission("promotions:read"),
  validate(
    z.object({
      body: z.object({
        items: z.array(
          z.object({
            productId: z.string(),
            name: z.string(),
            barcode: z.string().optional(),
            categoryId: z.string().optional(),
            quantity: z.number().positive(),
            unitPrice: z.number().nonnegative(),
            unitCost: z.number().nonnegative(),
            stock: z.number().default(0),
            minStock: z.number().default(0),
          }),
        ),
        paymentMethods: z.array(z.string()).default([]),
        manualDiscount: z.number().default(0),
      }),
    }),
  ),
  asyncHandler(async (req, res) => {
    const promotions = await PromotionModel.find(buildTenantFilter(req.auth!, { deletedAt: { $exists: false }, active: true })).lean();
    const result = calculateSaleTotals({
      products: req.body.items as SaleProductSnapshot[],
      promotions: promotions.map((promotion) => ({
        id: String(promotion._id),
        name: promotion.name,
        type: promotion.type === "category" ? "category_percentage" : promotion.type,
        discountValue: promotion.discountValue,
        startsAt: promotion.startsAt ?? undefined,
        endsAt: promotion.endsAt ?? undefined,
        active: promotion.active,
        priority: promotion.priority,
        stackable: promotion.stackable,
        productIds: promotion.productIds?.map(String),
        categoryIds: promotion.categoryIds?.map(String),
        paymentMethods: promotion.paymentMethods as never,
        minMargin: promotion.minMargin ?? undefined,
      })),
      paymentMethods: req.body.paymentMethods,
      manualDiscount: req.body.manualDiscount,
    });
    return ok(res, result);
  }),
);

export { router as promotionsRouter };
