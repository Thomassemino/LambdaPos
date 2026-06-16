import type { Request } from "express";
import { AuditLogModel } from "../../models";

export async function audit(req: Request, input: { action: string; entity: string; entityId?: string; payload?: unknown }) {
  await AuditLogModel.create({
    tenantId: req.auth?.tenantId,
    userId: req.auth?.userId,
    action: input.action,
    entity: input.entity,
    entityId: input.entityId,
    payload: input.payload,
    ip: req.ip,
    userAgent: req.header("user-agent"),
  });
}
