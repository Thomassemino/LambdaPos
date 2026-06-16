import mongoose from "mongoose";
import { Router } from "express";
import { z } from "zod";
import { requireAuth, requirePermission } from "../../middlewares/auth";
import { validate } from "../../middlewares/validate";
import {
  CashSessionModel,
  CustomerAccountMovementModel,
  CustomerModel,
  ProductModel,
  PromotionModel,
  SaleModel,
  SettingsModel,
  StockMovementModel,
} from "../../models";
import { audit } from "../audit/audit.service";
import { buildTenantFilter } from "../tenancy/tenant-scope";
import { asyncHandler } from "../../utils/async-handler";
import { ConflictError, NotFoundError, ValidationError } from "../../utils/errors";
import { created, ok } from "../../utils/response";
import {
  calculateSaleTotals,
  validateCreditLimit,
  validatePaymentCoverage,
  validateStockAvailability,
  type CheckoutPayment,
  type PaymentMethod,
  type SaleProductSnapshot,
  type SalePromotionRule,
} from "./sales.rules";

const router = Router();
router.use(requireAuth);

const saleBody = z.object({
  clientRequestId: z.string().min(8),
  customerId: z.string().optional(),
  items: z.array(z.object({ productId: z.string(), variantId: z.string().optional(), quantity: z.number().positive() })).min(1),
  payments: z.array(z.object({ method: z.string(), amount: z.number().positive(), reference: z.string().optional() })).min(1),
  manualDiscount: z.number().nonnegative().default(0),
  notes: z.string().optional(),
});

router.post(
  "/sales",
  requirePermission("sales:create"),
  validate(z.object({ body: saleBody })),
  asyncHandler(async (req, res) => {
    const existing = await SaleModel.findOne(buildTenantFilter(req.auth!, { clientRequestId: req.body.clientRequestId }));
    if (existing) return ok(res, existing, "Venta ya procesada por idempotencia");

    const cashSession = await CashSessionModel.findOne(buildTenantFilter(req.auth!, { status: "open" }));
    if (!cashSession) throw new ConflictError("No se puede vender sin caja abierta");

    const settings = await SettingsModel.findOne(buildTenantFilter(req.auth!, {}));
    if (!settings) throw new ConflictError("Tenant sin configuracion operativa");

    const productIds = req.body.items.map((item: { productId: string }) => item.productId);
    const products = await ProductModel.find(buildTenantFilter(req.auth!, { _id: { $in: productIds }, deletedAt: { $exists: false }, active: true }));
    if (products.length !== productIds.length) throw new NotFoundError("Uno o mas productos no existen");

    const snapshots: SaleProductSnapshot[] = req.body.items.map((item: { productId: string; quantity: number; variantId?: string }) => {
      const product = products.find((candidate) => candidate.id === item.productId);
      if (!product) throw new NotFoundError("Producto no encontrado");
      return {
        productId: product.id,
        variantId: item.variantId,
        name: String(product.get("name")),
        barcode: product.get("barcode") ? String(product.get("barcode")) : undefined,
        categoryId: product.get("categoryId")?.toString(),
        quantity: item.quantity,
        unitPrice: Number(product.get("price")),
        unitCost: Number(product.get("cost")),
        stock: Number(product.get("stock")),
        minStock: Number(product.get("minStock")),
      };
    });

    validateStockAvailability(snapshots, { allowNegativeStock: Boolean(settings.get("allowNegativeStock")) });

    const promotions = await PromotionModel.find(buildTenantFilter(req.auth!, { deletedAt: { $exists: false }, active: true })).lean();
    const paymentMethods = req.body.payments.map((payment: CheckoutPayment) => payment.method) as PaymentMethod[];
    const totals = calculateSaleTotals({
      products: snapshots,
      manualDiscount: req.body.manualDiscount,
      paymentMethods,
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
      })) as SalePromotionRule[],
    });
    validatePaymentCoverage(totals.total, req.body.payments);

    const creditPaymentTotal = req.body.payments
      .filter((payment: CheckoutPayment) => payment.method === "current_account")
      .reduce((sum: number, payment: CheckoutPayment) => sum + payment.amount, 0);

    let customer: any = null;
    if (creditPaymentTotal > 0 || req.body.customerId) {
      customer = await CustomerModel.findOne(buildTenantFilter(req.auth!, { _id: req.body.customerId }));
      if (!customer) throw new NotFoundError("Cliente requerido no encontrado");
    }
    validateCreditLimit(
      customer ? { currentBalance: Number(customer.get("currentBalance")), creditLimit: Number(customer.get("creditLimit")) } : undefined,
      creditPaymentTotal,
    );

    const session = await mongoose.startSession();
    let sale: InstanceType<typeof SaleModel> | null = null;
    await session.withTransaction(async () => {
      const saleNumber = await nextSaleNumber(req.auth!.tenantId!);
      [sale] = await SaleModel.create(
        [
          {
            tenantId: req.auth!.tenantId,
            saleNumber,
            clientRequestId: req.body.clientRequestId,
            userId: req.auth!.userId,
            cashSessionId: cashSession._id,
            customerId: customer?._id,
            items: totals.items,
            subtotal: totals.subtotal,
            discountTotal: totals.discountTotal,
            promotionDiscountTotal: totals.promotionDiscountTotal,
            manualDiscountTotal: totals.manualDiscountTotal,
            total: totals.total,
            payments: req.body.payments,
            notes: req.body.notes,
            appliedPromotion: totals.appliedPromotion,
          },
        ],
        { session },
      );

      for (const snapshot of snapshots) {
        const before = snapshot.stock;
        const after = snapshot.stock - snapshot.quantity;
        await ProductModel.updateOne({ _id: snapshot.productId }, { $inc: { stock: -snapshot.quantity } }, { session });
        await StockMovementModel.create(
          [
            {
              tenantId: req.auth!.tenantId,
              productId: snapshot.productId,
              variantId: snapshot.variantId,
              type: "sale",
              quantityDelta: -snapshot.quantity,
              stockBefore: before,
              stockAfter: after,
              reason: `Venta ${sale!.saleNumber}`,
              saleId: sale!._id,
              userId: req.auth!.userId,
            },
          ],
          { session },
        );
      }

      if (customer && creditPaymentTotal > 0) {
        const balanceAfter = Number(customer.get("currentBalance")) + creditPaymentTotal;
        await CustomerModel.updateOne({ _id: customer._id }, { currentBalance: balanceAfter }, { session });
        await CustomerAccountMovementModel.create(
          [
            {
              tenantId: req.auth!.tenantId,
              customerId: customer._id,
              type: "sale_credit",
              amount: creditPaymentTotal,
              balanceAfter,
              saleId: sale!._id,
              userId: req.auth!.userId,
              notes: `Venta ${sale!.saleNumber}`,
            },
          ],
          { session },
        );
      }

      if (totals.appliedPromotion) {
        await PromotionModel.updateOne({ _id: totals.appliedPromotion.id }, { $inc: { currentUses: 1 } }, { session });
      }
    });
    await session.endSession();

    await audit(req, { action: "sale.create", entity: "Sale", entityId: sale!.id, payload: { total: totals.total, payments: req.body.payments } });
    return created(res, sale);
  }),
);

router.get(
  "/sales",
  requirePermission("sales:read"),
  asyncHandler(async (req, res) => {
    const limit = Math.min(Number(req.query.limit ?? 50), 200);
    const sales = await SaleModel.find(buildTenantFilter(req.auth!, {})).sort({ createdAt: -1 }).limit(limit);
    return ok(res, sales);
  }),
);

router.get(
  "/sales/:id",
  requirePermission("sales:read"),
  asyncHandler(async (req, res) => {
    const sale = await SaleModel.findOne(buildTenantFilter(req.auth!, { _id: req.params.id }));
    if (!sale) throw new NotFoundError("Venta no encontrada");
    return ok(res, sale);
  }),
);

router.post(
  "/sales/:id/refund",
  requirePermission("sales:refund"),
  validate(z.object({ body: z.object({ reason: z.string().min(2) }) })),
  asyncHandler(async (req, res) => {
    const sale = await SaleModel.findOne(buildTenantFilter(req.auth!, { _id: req.params.id, status: "completed" }));
    if (!sale) throw new NotFoundError("Venta no encontrada o ya devuelta");
    const session = await mongoose.startSession();
    await session.withTransaction(async () => {
      sale.set("status", "refunded");
      sale.set("returnedAt", new Date());
      await sale.save({ session });
      for (const item of sale.get("items") ?? []) {
        const product = await ProductModel.findById(item.productId).session(session);
        if (!product) continue;
        const before = Number(product.get("stock"));
        const after = before + item.quantity;
        product.set("stock", after);
        await product.save({ session });
        await StockMovementModel.create(
          [
            {
              tenantId: req.auth!.tenantId,
              productId: item.productId,
              variantId: item.variantId,
              type: "return",
              quantityDelta: item.quantity,
              stockBefore: before,
              stockAfter: after,
              reason: req.body.reason,
              saleId: sale._id,
              userId: req.auth!.userId,
            },
          ],
          { session },
        );
      }
    });
    await session.endSession();
    await audit(req, { action: "sale.refund", entity: "Sale", entityId: sale.id, payload: req.body });
    return ok(res, sale);
  }),
);

router.get(
  "/sales/:id/ticket",
  requirePermission("sales:read"),
  asyncHandler(async (req, res) => {
    const sale = await SaleModel.findOne(buildTenantFilter(req.auth!, { _id: req.params.id }));
    if (!sale) throw new NotFoundError("Venta no encontrada");
    res.setHeader("content-type", "text/plain; charset=utf-8");
    return res.send(renderInternalTicket(sale.toJSON()));
  }),
);

async function nextSaleNumber(tenantId: string) {
  const count = await SaleModel.countDocuments({ tenantId });
  return `V-${new Date().getFullYear()}-${String(count + 1).padStart(6, "0")}`;
}

function renderInternalTicket(sale: Record<string, any>) {
  const lines = [
    "LambdaPOS",
    "Comprobante interno no fiscal",
    `Venta: ${sale.saleNumber}`,
    `Fecha: ${new Date(sale.createdAt).toLocaleString("es-AR")}`,
    "------------------------------",
    ...(sale.items ?? []).map((item: any) => `${item.quantity} x ${item.name}  $${item.total}`),
    "------------------------------",
    `TOTAL $${sale.total}`,
    "No valido como factura. TODO: integracion fiscal ARCA/AFIP futura.",
  ];
  return lines.join("\n");
}

export { router as salesRouter };
