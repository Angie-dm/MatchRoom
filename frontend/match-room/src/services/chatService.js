import { request } from "./apiClient";

function query(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  });
  return search.toString() ? `?${search}` : "";
}

export const chatService = {
  startRental: (propertyId) => request(`/properties/${encodeURIComponent(propertyId)}/conversations`, { method: "POST" }),
  conversations: (params) => request(`/conversations${query(params)}`),
  conversation: (id) => request(`/conversations/${encodeURIComponent(id)}`),
  messages: (id, params) => request(`/conversations/${encodeURIComponent(id)}/messages${query(params)}`),
  send: (id, body, clientMessageId) => request(`/conversations/${encodeURIComponent(id)}/messages`, {
    method: "POST",
    body: JSON.stringify({ body, clientMessageId }),
  }),
  delivered: (id) => request(`/conversations/${encodeURIComponent(id)}/delivered`, { method: "POST" }),
  read: (id) => request(`/conversations/${encodeURIComponent(id)}/read`, { method: "POST" }),
};
