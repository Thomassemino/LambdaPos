import type { Permission, Role } from "../modules/auth/permissions";

declare global {
  namespace Express {
    interface Request {
      auth?: {
        userId: string;
        tenantId?: string;
        role: Role;
        permissions: Permission[];
        email: string;
      };
      requestId?: string;
    }
  }
}

export {};
