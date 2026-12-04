import { useAuth } from "./useAuth";
import { identityDisplayName } from "../utils/authIdentity";

export function useCurrentUser() {
  const { user, status, refreshSession } = useAuth();
  const nombre = identityDisplayName(user);

  return {
    id: user?.id ?? null,
    nombre,
    email: user?.email || "",
    primerNombre: nombre.split(" ")[0],
    ciudad: "Ubicación sin especificar",
    zonas: [],
    presupuestoMin: null,
    presupuestoMax: null,
    perfilPct: 0,
    isAuthenticated: status === "authenticated" || status === "demo",
    isLoading: status === "loading",
    sessionUnavailable: status === "unavailable",
    isDemo: status === "demo",
    activeMode: user?.activeMode ?? "seeker",
    landlordEnabled: Boolean(user?.landlordEnabled),
    refreshSession,
  };
}
