import { request } from "./apiClient";

export const diditIdentityService = {
  status: () => request("/identity-verification/me"),
  createSession: () => request("/identity-verification/me/session", { method: "POST" }),
};
