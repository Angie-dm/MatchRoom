import { request } from "./apiClient";

export const authService = {
  async login({ email, password }) {
    return request("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
  },

  async loginWithGoogle(credential) {
    return request("/auth/google", { method: "POST", body: JSON.stringify({ credential }) });
  },

  async register(profile) {
    return request("/auth/register", {
      method: "POST",
      body: JSON.stringify({
        email: profile.correo,
        password: profile.password,
        acceptTerms: Boolean(profile.terminos),
        adultDeclared: true,
      }),
    });
  },

  async me() { return request("/auth/me"); },
  async acceptLegal() {
    return request("/auth/legal/accept", {
      method: "POST",
      body: JSON.stringify({ acceptTerms: true, adultDeclared: true }),
    });
  },
  async logout() { return request("/auth/logout", { method: "POST" }); },
  async resendEmailVerification() { return request("/auth/email/resend", { method: "POST" }); },
  async verifyEmail(token) { return request("/auth/email/verify", { method: "POST", body: JSON.stringify({ token }) }); },
  async updateMode(mode) { return request("/auth/me/mode", { method: "PATCH", body: JSON.stringify({ mode }) }); },
  async enableLandlord() { return request("/auth/me/landlord", { method: "POST" }); },
};
