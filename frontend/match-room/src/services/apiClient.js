const configuredUrl = import.meta.env.VITE_API_URL;
// A production bundle must receive its API origin explicitly. The localhost
// fallback is intentionally limited to Vite development.
export const API_URL = (configuredUrl || (import.meta.env.DEV ? "http://localhost:3000/api/v1" : "")).replace(/\/$/, "");
const REQUEST_TIMEOUT_MS = 15_000;

export class ApiError extends Error {
  constructor(message, status = 0, retryAfterSeconds = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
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
      throw new ApiError("El servidor tardó demasiado en responder. Intenta de nuevo.");
    }
    throw new ApiError("No pudimos conectarnos. Revisa tu conexión e intenta de nuevo.");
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
      502: "El servicio no está disponible por ahora.",
      503: "El servicio no está disponible por ahora.",
    };
    const retryAfter = Number(response.headers.get("Retry-After"));
    throw new ApiError(
      publicMessages[response.status] || "No pudimos completar la solicitud.",
      response.status,
      Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : null,
    );
  }
  return body;
}
