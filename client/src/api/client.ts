const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:4000/api";

export type ApiSession = {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    name: string;
    email: string;
    role: "system_owner" | "admin" | "supervisor" | "cajero";
    tenantId?: string;
  };
  permissions: string[];
};

export type ApiEnvelope<T> = {
  status: "success" | "error";
  message?: string;
  data: T;
};

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public body?: unknown,
  ) {
    super(message);
  }
}

export async function apiRequest<T>(path: string, options: RequestInit & { token?: string } = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set("content-type", headers.get("content-type") ?? "application/json");
  if (options.token) headers.set("authorization", `Bearer ${options.token}`);

  const response = await fetch(`${API_URL}${path}`, { ...options, headers });
  const contentType = response.headers.get("content-type") ?? "";
  const body = contentType.includes("application/json") ? await response.json() : await response.text();
  if (!response.ok) {
    throw new ApiError(typeof body === "object" && body && "message" in body ? String(body.message) : "Error de API", response.status, body);
  }

  if (typeof body === "object" && body && "data" in body) return (body as ApiEnvelope<T>).data;
  return body as T;
}

export const api = {
  login(email: string, password: string) {
    return apiRequest<ApiSession>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
  },
  logout(refreshToken: string | undefined, token: string) {
    return apiRequest<{ loggedOut: boolean }>("/auth/logout", { method: "POST", token, body: JSON.stringify({ refreshToken }) });
  },
  me(token: string) {
    return apiRequest<Pick<ApiSession, "user" | "permissions">>("/auth/me", { token });
  },
  list<T>(path: string, token: string) {
    return apiRequest<T[]>(path, { token });
  },
  get<T>(path: string, token: string) {
    return apiRequest<T>(path, { token });
  },
  post<T>(path: string, token: string, body: unknown) {
    return apiRequest<T>(path, { method: "POST", token, body: JSON.stringify(body) });
  },
  patch<T>(path: string, token: string, body: unknown) {
    return apiRequest<T>(path, { method: "PATCH", token, body: JSON.stringify(body) });
  },
};

export { API_URL };
