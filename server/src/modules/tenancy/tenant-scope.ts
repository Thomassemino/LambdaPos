import { ForbiddenError } from "../../utils/errors";
import type { Role } from "../auth/permissions";

export type TenantActor = {
  tenantId?: string | null;
  role: Role;
};

type UnsafeFilter = Record<string, unknown>;

export function resolveTenantIdForRequest(actor: TenantActor, explicitTenantId?: string | null): string {
  if (actor.role === "system_owner") {
    if (!explicitTenantId) {
      throw new ForbiddenError("La operación tenant-scoped requiere tenant explícito para system_owner");
    }
    return explicitTenantId;
  }

  if (!actor.tenantId) {
    throw new ForbiddenError("Token sin tenant asociado");
  }

  return actor.tenantId;
}

export function buildTenantFilter<TFilter extends UnsafeFilter>(
  actor: TenantActor,
  unsafeFilter: TFilter = {} as TFilter,
  explicitTenantId?: string | null,
): Omit<TFilter, "tenantId"> & { tenantId: string } {
  const { tenantId: _ignoredTenant, ...rest } = unsafeFilter;
  return {
    ...rest,
    tenantId: resolveTenantIdForRequest(actor, explicitTenantId),
  } as Omit<TFilter, "tenantId"> & { tenantId: string };
}
