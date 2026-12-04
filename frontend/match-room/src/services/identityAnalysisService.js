import { request } from "./apiClient";

export const identityAnalysisService = {
  analyze(front, back) {
    const body = new FormData();
    body.append("images", front);
    body.append("images", back);
    return request("/identity-analysis/me", { method: "POST", body, timeoutMs: 120_000 });
  },
};
