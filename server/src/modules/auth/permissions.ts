export const roles = ["system_owner", "admin", "supervisor", "cajero"] as const;
export type Role = (typeof roles)[number];

export const permissions = [
  "tenants:read",
  "tenants:write",
  "users:read",
  "users:write",
  "products:read",
  "products:write",
  "categories:read",
  "categories:write",
  "suppliers:read",
  "suppliers:write",
  "customers:read",
  "customers:write",
  "sales:create",
  "sales:refund",
  "sales:read",
  "payments:create",
  "cash:open",
  "cash:close",
  "cash:movement",
  "stock:read",
  "stock:write",
  "promotions:read",
  "promotions:write",
  "reports:read",
  "reports:sensitive",
  "settings:read",
  "settings:write",
  "audit:read",
  "exports:create",
  "sync:write",
] as const;

export type Permission = (typeof permissions)[number];

export const rolePermissions: Record<Role, Permission[]> = {
  system_owner: ["tenants:read", "tenants:write", "reports:read"],
  admin: [
    "users:read",
    "users:write",
    "products:read",
    "products:write",
    "categories:read",
    "categories:write",
    "suppliers:read",
    "suppliers:write",
    "customers:read",
    "customers:write",
    "sales:create",
    "sales:refund",
    "sales:read",
    "payments:create",
    "cash:open",
    "cash:close",
    "cash:movement",
    "stock:read",
    "stock:write",
    "promotions:read",
    "promotions:write",
    "reports:read",
    "reports:sensitive",
    "settings:read",
    "settings:write",
    "audit:read",
    "exports:create",
    "sync:write",
  ],
  supervisor: [
    "products:read",
    "products:write",
    "categories:read",
    "categories:write",
    "suppliers:read",
    "suppliers:write",
    "customers:read",
    "customers:write",
    "sales:create",
    "sales:refund",
    "sales:read",
    "payments:create",
    "cash:open",
    "cash:close",
    "cash:movement",
    "stock:read",
    "stock:write",
    "promotions:read",
    "promotions:write",
    "reports:read",
    "settings:read",
    "settings:write",
    "exports:create",
    "sync:write",
  ],
  cajero: [
    "products:read",
    "categories:read",
    "customers:read",
    "sales:create",
    "payments:create",
    "cash:open",
    "stock:read",
    "settings:read",
    "sync:write",
  ],
};

export function roleHasPermission(role: Role, permission: Permission): boolean {
  return rolePermissions[role]?.includes(permission) ?? false;
}

export function assertKnownRole(role: string): asserts role is Role {
  if (!roles.includes(role as Role)) {
    throw new Error(`Rol desconocido: ${role}`);
  }
}
