import { WifiOff } from "lucide-react";
import { useConnectionStatus } from "../hooks/useConnectionStatus";

export default function ConnectionStatus() {
  const { online, apiAvailable } = useConnectionStatus();
  if (online && apiAvailable) return null;
  const message = !online
    ? "Sin conexión. Mostrando información guardada."
    : "El servidor no está disponible por ahora. Puedes seguir consultando el contenido descargado.";
  return <div role="status" className="fixed inset-x-0 top-0 z-[90] flex items-center justify-center gap-2 bg-brand-100 px-4 py-2 text-center text-xs font-medium text-brand-700"><WifiOff size={14} aria-hidden="true" />{message}</div>;
}
