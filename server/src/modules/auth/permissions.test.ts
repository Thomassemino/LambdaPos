import { describe, expect, it } from "vitest";
import { roleHasPermission, rolePermissions } from "./permissions";

describe("role permissions", () => {
  it("cajero vende pero no administra productos ni reportes sensibles", () => {
    expect(roleHasPermission("cajero", "sales:create")).toBe(true);
    expect(roleHasPermission("cajero", "products:write")).toBe(false);
    expect(roleHasPermission("cajero", "reports:sensitive")).toBe(false);
  });

  it("system_owner no hereda operaciones tenant-scoped de caja", () => {
    expect(roleHasPermission("system_owner", "tenants:write")).toBe(true);
    expect(roleHasPermission("system_owner", "sales:create")).toBe(false);
  });

  it("todos los roles declarados tienen permisos explícitos", () => {
    expect(Object.keys(rolePermissions).sort()).toEqual([
      "admin",
      "cajero",
      "supervisor",
      "system_owner",
    ]);
  });
});
