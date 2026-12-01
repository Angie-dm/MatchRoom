import { request } from "./apiClient";

export const notificationsService = {
  list: (params = {}) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => { if (value !== undefined && value !== null) query.set(key, String(value)); });
    return request(`/notifications${query.size ? `?${query}` : ""}`);
  },
  markRead: (id) => request(`/notifications/${encodeURIComponent(id)}/read`, { method: "POST" }),
  markAllRead: () => request("/notifications/read-all", { method: "POST" }),
  preferences: () => request("/notifications/preferences/me"),
  updatePreferences: (patch) => request("/notifications/preferences/me", { method: "PATCH", body: JSON.stringify(patch) }),
};
