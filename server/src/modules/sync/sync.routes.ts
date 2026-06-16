import { Router } from "express";
import { z } from "zod";
import { requireAuth, requirePermission } from "../../middlewares/auth";
import { validate } from "../../middlewares/validate";
import { SyncOperationModel } from "../../models";
import { buildTenantFilter } from "../tenancy/tenant-scope";
import { asyncHandler } from "../../utils/async-handler";
import { created, ok } from "../../utils/response";

const router = Router();
router.use(requireAuth);

router.get(
  "/sync/pending-state",
  requirePermission("sync:write"),
  asyncHandler(async (_req, res) => ok(res, { serverTime: new Date().toISOString(), strategy: "clientRequestId idempotency + FIFO client queue" })),
);

router.post(
  "/sync/ack",
  requirePermission("sync:write"),
  validate(z.object({ body: z.object({ clientRequestId: z.string().min(8), operationType: z.string(), entity: z.string().optional(), entityId: z.string().optional() }) })),
  asyncHandler(async (req, res) => {
    const existing = await SyncOperationModel.findOne(buildTenantFilter(req.auth!, { clientRequestId: req.body.clientRequestId }));
    if (existing) return ok(res, existing, "Operacion ya registrada");
    const op = await SyncOperationModel.create({ ...req.body, tenantId: req.auth!.tenantId, userId: req.auth!.userId, status: "processed" });
    return created(res, op);
  }),
);

export { router as syncRouter };
