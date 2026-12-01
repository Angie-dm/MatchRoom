import { request } from "./apiClient";
import { readPublicCache, writePublicCache } from "./catalogCache";

const PUBLIC_PROPERTIES_TTL_MS = 30 * 60 * 1000;

function query(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).sort(([left], [right]) => left.localeCompare(right)).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") return;
    search.set(key, Array.isArray(value) ? value.join(",") : String(value));
  });
  return search.toString() ? `?${search}` : "";
}

async function cachedPublicRequest(path, { signal } = {}) {
  const cacheKey = `public-properties:${path}`;
  try {
    const response = await request(path, { signal });
    await writePublicCache(cacheKey, response, PUBLIC_PROPERTIES_TTL_MS);
    return response;
  } catch (error) {
    if (error.name === "AbortError") throw error;
    const cached = await readPublicCache(cacheKey);
    if (cached) return cached;
    throw error;
  }
}

export const propertyService = {
  search: (filters, options) => cachedPublicRequest(`/properties${query(filters)}`, options),
  detail: (id, options) => cachedPublicRequest(`/properties/${encodeURIComponent(id)}`, options),
  mine: (filters) => request(`/properties/me${query(filters)}`),
  mineDetail: (id) => request(`/properties/me/${encodeURIComponent(id)}`),
  create: (payload) => request("/properties", { method: "POST", body: JSON.stringify(payload) }),
  update: (id, payload) => request(`/properties/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(payload) }),
  replaceAmenities: (id, amenityIds) => request(`/properties/${encodeURIComponent(id)}/amenities`, { method: "PUT", body: JSON.stringify({ amenityIds }) }),
  submitReview: (id) => request(`/properties/${encodeURIComponent(id)}/submit-review`, { method: "POST" }),
  changeStatus: (id, status, reason) => request(`/properties/${encodeURIComponent(id)}/status`, { method: "PATCH", body: JSON.stringify({ status, ...(reason ? { reason } : {}) }) }),
  remove: (id) => request(`/properties/${encodeURIComponent(id)}`, { method: "DELETE" }),
};
