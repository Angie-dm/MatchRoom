import { useEffect, useState } from "react";
import { API_URL } from "../services/apiClient";
import { useOnlineStatus } from "./useOnlineStatus";

const CHECK_INTERVAL_MS = 60_000;
const CHECK_TIMEOUT_MS = 5_000;

// navigator.onLine only reports a network interface. Health is public and
// independent from cookies, so this check cannot race with auth/me or alter a
// server session. API_URL itself is a prefix, not an endpoint.
async function apiIsReachable() {
  if (!API_URL) return false;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), CHECK_TIMEOUT_MS);
  try {
    const response = await fetch(`${API_URL}/health`, {
      method: "GET",
      credentials: "omit",
      cache: "no-store",
      signal: controller.signal,
    });
    return response.ok;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timeout);
  }
}

export function useConnectionStatus() {
  const online = useOnlineStatus();
  const [apiAvailable, setApiAvailable] = useState(true);

  useEffect(() => {
    if (!online) return undefined;

    let active = true;
    const check = async () => {
      const available = await apiIsReachable();
      if (active) setApiAvailable(available);
    };
    void check();
    const interval = window.setInterval(() => void check(), CHECK_INTERVAL_MS);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [online]);

  return { online, apiAvailable: online && apiAvailable };
}
