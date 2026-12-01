import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { authService } from "../services/authService";

export default function VerificarCorreo() {
  const [params] = useSearchParams();
  const token = params.get("token");
  const [state, setState] = useState(() => token ? "loading" : "invalid");

  useEffect(() => {
    if (!token) return;
    authService.verifyEmail(token)
      .then(() => setState("success"))
      .catch(() => setState("invalid"));
  }, [token]);

  const message = state === "loading" ? "Confirmando tu correo…" : state === "success"
    ? "Tu correo fue confirmado correctamente. Ya puedes volver a Match Room."
    : "Este enlace no es válido, ya fue utilizado o venció.";
  return <main className="mx-auto grid min-h-dvh max-w-lg place-items-center p-6"><section className="w-full rounded-3xl border border-line bg-white p-6 text-center shadow-sm"><h1 className="font-display text-2xl font-semibold">Verificación de correo</h1><p role="status" className="mt-4 text-sm text-muted">{message}</p><Link to="/login" className="mt-6 inline-flex rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white">Ir a iniciar sesión</Link></section></main>;
}
