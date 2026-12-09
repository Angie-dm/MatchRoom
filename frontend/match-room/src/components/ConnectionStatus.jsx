import { RefreshCw, WifiOff } from "lucide-react";
import { useConnectionStatus } from "../hooks/useConnectionStatus";

export default function ConnectionStatus() {
  const { online, apiAvailable, apiState, retry } = useConnectionStatus();
  if (online && apiAvailable) return null;
  const message = !online
    ? "Sin conexión. Mostrando información guardada."
    : apiState === "checking"
      ? "Comprobando conexión con el servidor…"
      : "El servidor no está disponible por ahora. Puedes seguir consultando el contenido descargado.";
  return <div role="status" className="fixed inset-x-0 top-0 z-[90] flex flex-wrap items-center justify-center gap-2 bg-brand-100 px-4 py-2 text-center text-xs font-medium text-brand-700"><WifiOff size={14} aria-hidden="true" />{message}{online && apiState === "unavailable" && <button type="button" onClick={() => void retry()} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold underline hover:bg-white/60"><RefreshCw size={13} aria-hidden="true" />Reintentar</button>}</div>;
}
