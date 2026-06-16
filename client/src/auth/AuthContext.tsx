import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { api, type ApiSession } from "../api/client";

const STORAGE_KEY = "lambdapos.session";

type AuthContextValue = {
  session: ApiSession | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  isAuthenticated: boolean;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<ApiSession | null>(() => {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as ApiSession;
    } catch {
      window.localStorage.removeItem(STORAGE_KEY);
      return null;
    }
  });

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      isAuthenticated: Boolean(session?.accessToken),
      async login(email, password) {
        const nextSession = await api.login(email, password);
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextSession));
        setSession(nextSession);
      },
      async logout() {
        const previous = session;
        window.localStorage.removeItem(STORAGE_KEY);
        setSession(null);
        if (previous?.accessToken) {
          try {
            await api.logout(previous.refreshToken, previous.accessToken);
          } catch {
            // Logout local gana: si la red falla igual se corta la sesión del browser.
          }
        }
      },
    }),
    [session],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth debe usarse dentro de AuthProvider");
  return context;
}
