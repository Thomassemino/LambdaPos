import { Router } from "express";
import { requireAuth, requirePermission } from "../../middlewares/auth";
import { AuditLogModel, CashMovementModel, CashSessionModel, CustomerModel, SaleModel, StockMovementModel } from "../../models";
import { buildTenantFilter } from "../tenancy/tenant-scope";
import { asyncHandler } from "../../utils/async-handler";
import { ok } from "../../utils/response";

const router = Router();
router.use(requireAuth);

router.get(
  "/reports/summary",
  requirePermission("reports:read"),
  asyncHandler(async (req, res) => {
    const tenantFilter = buildTenantFilter(req.auth!, {});
    const [sales, debtors, stockMovements, cashSessions] = await Promise.all([
      SaleModel.find(tenantFilter).lean(),
      CustomerModel.find(buildTenantFilter(req.auth!, { currentBalance: { $gt: 0 }, deletedAt: { $exists: false } })).lean(),
      StockMovementModel.find(tenantFilter).sort({ createdAt: -1 }).limit(20).lean(),
      CashSessionModel.find(tenantFilter).sort({ openedAt: -1 }).limit(10).lean(),
    ]);
    const totalRevenue = sales.reduce((sum, sale) => sum + sale.total, 0);
    const totalCost = sales.reduce(
      (sum, sale) => sum + (sale.items ?? []).reduce((itemSum, item) => itemSum + item.unitCost * item.quantity, 0),
      0,
    );
    return ok(res, {
      totalRevenue,
      tickets: sales.length,
      averageTicket: sales.length ? totalRevenue / sales.length : 0,
      grossMargin: totalRevenue ? ((totalRevenue - totalCost) / totalRevenue) * 100 : 0,
      currentAccountDebt: debtors.reduce((sum, customer) => sum + customer.currentBalance, 0),
      debtors: debtors.length,
      stockMovements,
      cashSessions,
    });
  }),
);

router.get(
  "/reports/top-products",
  requirePermission("reports:read"),
  asyncHandler(async (req, res) => {
    const rows = await SaleModel.aggregate([
      { $match: { tenantId: req.auth!.tenantId } },
      { $unwind: "$items" },
      {
        $group: {
          _id: "$items.productId",
          name: { $first: "$items.name" },
          units: { $sum: "$items.quantity" },
          revenue: { $sum: "$items.total" },
          cost: { $sum: { $multiply: ["$items.unitCost", "$items.quantity"] } },
        },
      },
      { $addFields: { margin: { $cond: [{ $eq: ["$revenue", 0] }, 0, { $multiply: [{ $divide: [{ $subtract: ["$revenue", "$cost"] }, "$revenue"] }, 100] }] } } },
      { $sort: { revenue: -1 } },
      { $limit: 25 },
    ]);
    return ok(res, rows);
  }),
);

router.get(
  "/reports/audit",
  requirePermission("audit:read"),
  asyncHandler(async (req, res) => ok(res, await AuditLogModel.find(buildTenantFilter(req.auth!, {})).sort({ createdAt: -1 }).limit(200))),
);

router.get(
  "/reports/cash-movements",
  requirePermission("reports:read"),
  asyncHandler(async (req, res) => ok(res, await CashMovementModel.find(buildTenantFilter(req.auth!, {})).sort({ createdAt: -1 }).limit(200))),
);

export { router as reportsRouter };
