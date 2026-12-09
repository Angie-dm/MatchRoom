import { ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { diditIdentityService } from "../services/diditIdentityService";
import Button from "./ui/Button";

export default function DiditIdentityVerification({ onStatusChange }) {
  const [state, setState] = useState(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      diditIdentityService.status().then((next) => { setState(next); }).catch(() => {});
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const start = async () => {
    setStarting(true); setError("");
    try {
      const next = await diditIdentityService.createSession();
      setState(next); onStatusChange?.(next);
      if (next.verificationUrl) window.location.assign(next.verificationUrl);
      else if (next.status === "in_progress") setError("Ya hay una verificación en curso. Continúa desde la ventana de Didit que abriste.");
    } catch (requestError) { setError(requestError.message || "No pudimos iniciar la verificación con Didit."); }
    finally { setStarting(false); }
  };

  if (state?.verified) return <p className="mt-3 inline-flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700"><ShieldCheck size={16}/>Identidad verificada por Didit.</p>;

  return <div className="mt-3"><p className="text-xs leading-5 text-muted">La verificación de identidad con Didit es independiente del correo y solo se requiere para publicar propiedades.</p>{state?.mode === "sandbox" && <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">Modo de pruebas: una aprobación Sandbox no verifica oficialmente tu identidad.</p>}<Button className="mt-3 w-full" disabled={starting} onClick={start}>{starting ? "Abriendo Didit…" : "Verificar mi identidad"}</Button>{error && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-xs text-red-700">{error}</p>}</div>;
}
