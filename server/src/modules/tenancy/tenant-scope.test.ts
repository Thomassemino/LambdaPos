import { describe, expect, it } from "vitest";
import { buildTenantFilter, resolveTenantIdForRequest } from "./tenant-scope";

describe("tenant scope", () => {
  it("inyecta tenantId del token y conserva filtros funcionales", () => {
    expect(buildTenantFilter({ tenantId: "tenant-a", role: "admin" }, { active: true })).toEqual({
      active: true,
      tenantId: "tenant-a",
    });
  });

  it("ignora tenantId malicioso enviado por el cliente", () => {
    expect(buildTenantFilter({ tenantId: "real-tenant", role: "cajero" }, { tenantId: "otro" })).toEqual({
      tenantId: "real-tenant",
    });
  });

  it("system_owner debe operar con tenant explícito para recursos scoped", () => {
    expect(() => resolveTenantIdForRequest({ role: "system_owner" })).toThrow(/tenant/i);
    expect(resolveTenantIdForRequest({ role: "system_owner" }, "tenant-b")).toBe("tenant-b");
  });
});
