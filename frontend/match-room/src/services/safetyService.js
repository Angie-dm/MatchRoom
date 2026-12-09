import { request } from "./apiClient";

export const safetyService = {
  block: (userId) => request(`/safety/users/${encodeURIComponent(userId)}/block`, { method: "POST" }),
  listBlocks: () => request("/safety/users/me/blocks"),
  unblock: (userId) => request(`/safety/users/${encodeURIComponent(userId)}/block`, { method: "DELETE" }),
};
