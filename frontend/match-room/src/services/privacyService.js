import { request } from "./apiClient";

export const privacyService = {
  me: () => request("/privacy/me"),
  update: (patch) => request("/privacy/me", { method: "PATCH", body: JSON.stringify(patch) }),
};
