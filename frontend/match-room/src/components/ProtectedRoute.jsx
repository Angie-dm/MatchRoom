import { Navigate } from "react-router-dom";
import { useCurrentUser } from "../hooks/useCurrentUser";
import Button from "./ui/Button";

export default function ProtectedRoute({ children }) {
  const { isAuthenticated, isLoading, sessionUnavailable, refreshSession } = useCurrentUser();
  if (isLoading) return <div className="min-h-dvh bg-canvas" aria-busy="true" />;
  if (sessionUnavailable) return <div className="grid min-h-dvh place-items-center bg-canvas p-6 text-center"><div className="max-w-sm rounded-3xl border border-line bg-white p-6 shadow-sm"><h1 className="font-display text-xl font-semibold">No pudimos verificar tu sesión</h1><p className="mt-2 text-sm text-muted">El servidor puede estar iniciando o no responder temporalmente. Tu sesión no se cerró.</p><Button className="mt-5" onClick={() => void refreshSession()}>Reintentar</Button></div></div>;
  return isAuthenticated ? children : <Navigate to="/login" replace />;
}
