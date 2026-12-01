import { request } from "./apiClient";

function query(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") return;
    search.set(key, Array.isArray(value) ? value.join(",") : String(value));
  });
  return search.toString() ? `?${search}` : "";
}

export const matchingService = {
  roommates: (filters) => request(`/roommates${query(filters)}`),
  roommate: (userId) => request(`/roommates/${encodeURIComponent(userId)}`),
  setInterest: (targetUserId, action = "interested") => request("/interests", {
    method: "POST",
    body: JSON.stringify({ targetUserId, action }),
  }),
  receivedInterests: (filters) => request(`/interests/received${query(filters)}`),
  sentInterests: (filters) => request(`/interests/sent${query(filters)}`),
  matches: (filters) => request(`/matches${query(filters)}`),
  unmatch: (matchId) => request(`/matches/${encodeURIComponent(matchId)}/unmatch`, { method: "POST" }),
};
