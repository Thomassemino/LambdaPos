import { Router } from "express";
import { z } from "zod";
import { requireAuth, requirePermission } from "../../middlewares/auth";
import { validate } from "../../middlewares/validate";
import { SettingsModel } from "../../models";
import { audit } from "../audit/audit.service";
import { buildTenantFilter } from "../tenancy/tenant-scope";
import { asyncHandler } from "../../utils/async-handler";
import { NotFoundError } from "../../utils/errors";
import { ok } from "../../utils/response";

const router = Router();
router.use(requireAuth);

const settingsBody = z.object({
  businessName: z.string().min(2).optional(),
  legalName: z.string().optional(),
  cuit: z.string().optional(),
  fiscalCondition: z.string().optional(),
  operationalMode: z.string().optional(),
  allowNegativeStock: z.boolean().optional(),
  allowDiscounts: z.boolean().optional(),
  offlineModeEnabled: z.boolean().optional(),
  enabledPaymentMethods: z.array(z.string()).optional(),
  ticketTemplate: z.record(z.unknown()).optional(),
  futureFiscalConfig: z.record(z.unknown()).optional(),
});

router.get(
  "/settings",
  requirePermission("settings:read"),
  asyncHandler(async (req, res) => {
    const settings = await SettingsModel.findOne(buildTenantFilter(req.auth!, {}));
    if (!settings) throw new NotFoundError("Configuracion no encontrada");
    return ok(res, settings);
  }),
);

router.patch(
  "/settings",
  requirePermission("settings:write"),
  validate(z.object({ body: settingsBody })),
  asyncHandler(async (req, res) => {
    const settings = await SettingsModel.findOneAndUpdate(buildTenantFilter(req.auth!, {}), req.body, { new: true, runValidators: true });
    if (!settings) throw new NotFoundError("Configuracion no encontrada");
    await audit(req, { action: "settings.update", entity: "Settings", entityId: settings.id, payload: req.body });
    return ok(res, settings);
  }),
);

export { router as settingsRouter };
