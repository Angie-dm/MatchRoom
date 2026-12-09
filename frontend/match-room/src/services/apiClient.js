const configuredUrl = import.meta.env.VITE_API_URL;
// A production bundle must receive its API origin explicitly. The localhost
// fallback is intentionally limited to Vite development.
export const API_URL = (configuredUrl || (import.meta.env.DEV ? "http://localhost:3000/api/v1" : "")).replace(/\/$/, "");
const REQUEST_TIMEOUT_MS = 15_000;

export class ApiError extends Error {
  constructor(message, status = 0, retryAfterSeconds = null, kind = "http") {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
    this.kind = kind;
    this.retryable = kind === "offline" || kind === "connection" || kind === "timeout" || kind === "backend_unavailable";
  }
}

export async function request(path, options = {}) {
  if (!API_URL) {
    throw new ApiError("Esta versión no está conectada a un servidor.");
  }
  const { signal: callerSignal, timeoutMs = REQUEST_TIMEOUT_MS, ...fetchOptions } = options;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort("timeout"), timeoutMs);
  const abortFromCaller = () => controller.abort(callerSignal?.reason);
  callerSignal?.addEventListener("abort", abortFromCaller, { once: true });

  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      credentials: "include",
      cache: "no-store",
      ...fetchOptions,
      signal: controller.signal,
      headers: { ...(fetchOptions.body instanceof FormData ? {} : { "Content-Type": "application/json" }), ...(fetchOptions.headers || {}) },
    });
  } catch (error) {
    if (callerSignal?.aborted) throw error;
    if (controller.signal.reason === "timeout") {
      throw new ApiError("El servidor tardó demasiado en responder. Intenta de nuevo.", 0, null, "timeout");
    }
    if (navigator.onLine === false) {
      throw new ApiError("No tienes conexión a Internet. Revisa tu red e intenta de nuevo.", 0, null, "offline");
    }
    throw new ApiError("No pudimos contactar al servidor. Puede estar iniciando; intenta de nuevo en unos segundos.", 0, null, "connection");
  } finally {
    window.clearTimeout(timeout);
    callerSignal?.removeEventListener("abort", abortFromCaller);
  }

  if (response.status === 204) return null;
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const publicMessages = {
      400: "Revisa los datos proporcionados.",
      401: "Tu sesión expiró o los datos de acceso no son correctos.",
      403: "No tienes permiso para realizar esta acción.",
      404: "No encontramos el recurso solicitado.",
      409: "Ya existe una cuenta con este correo.",
      429: "Demasiados intentos. Intenta de nuevo más tarde.",
      500: "Ocurrió un problema. Intenta nuevamente.",
      502: "El servidor no está disponible por ahora. Intenta de nuevo en unos segundos.",
      503: "El servidor no está disponible por ahora. Intenta de nuevo en unos segundos.",
      504: "El servidor tardó demasiado en responder. Intenta de nuevo.",
    };
    const retryAfter = Number(response.headers.get("Retry-After"));
    throw new ApiError(
      publicMessages[response.status] || "No pudimos completar la solicitud.",
      response.status,
      Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : null,
      response.status === 401
        ? "session_expired"
        : response.status === 502 || response.status === 503 || response.status === 504
          ? "backend_unavailable"
          : "http",
    );
  }
  return body;
}
