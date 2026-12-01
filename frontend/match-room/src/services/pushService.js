import { request } from "./apiClient";
import { deleteToken, getToken, onMessage } from "firebase/messaging";
import { firebaseConfigured, messagingClient } from "../firebase";

let foregroundListener;

export const pushService = {
  supported: () => "serviceWorker" in navigator && "Notification" in window && firebaseConfigured(),
  async status() {
    const messaging = await messagingClient();
    if (!messaging) return { subscribed: false };
    const registration = await navigator.serviceWorker.ready;
    const token = await getToken(messaging, { vapidKey: import.meta.env.VITE_FIREBASE_VAPID_KEY, serviceWorkerRegistration: registration });
    if (!token) return { subscribed: false };
    return request("/notifications/push/subscription/me", { headers: { "X-FCM-Token": token } });
  },
  async enable() {
    if (!this.supported()) throw new Error("Este navegador no es compatible con notificaciones push.");
    const permission = await Notification.requestPermission();
    if (permission !== "granted") throw new Error(permission === "denied" ? "Las notificaciones están bloqueadas en el navegador." : "No autorizaste las notificaciones.");
    const registration = await navigator.serviceWorker.ready;
    const messaging = await messagingClient();
    if (!messaging) throw new Error("Firebase Messaging no está disponible en este navegador.");
    const token = await getToken(messaging, { vapidKey: import.meta.env.VITE_FIREBASE_VAPID_KEY, serviceWorkerRegistration: registration });
    if (!token) throw new Error("No pudimos obtener el token de notificaciones.");
    await request("/notifications/push/subscription", { method: "POST", body: JSON.stringify({ token }) });
    onMessage(messaging, (payload) => window.dispatchEvent(new CustomEvent("matchroom:push-message", { detail: payload })));
    return { subscribed: true };
  },
  async disable() {
    const messaging = await messagingClient();
    if (!messaging) return { subscribed: false };
    const token = await getToken(messaging, { vapidKey: import.meta.env.VITE_FIREBASE_VAPID_KEY, serviceWorkerRegistration: await navigator.serviceWorker.ready });
    if (!token) return { subscribed: false };
    await request("/notifications/push/subscription", { method: "DELETE", body: JSON.stringify({ token }) });
    await deleteToken(messaging);
    return { subscribed: false };
  },
  async listenForForegroundMessages() {
    if (foregroundListener) return;
    const messaging = await messagingClient();
    if (!messaging) return;
    foregroundListener = onMessage(messaging, (payload) => {
      window.dispatchEvent(new CustomEvent("matchroom:push-message", { detail: payload }));
    });
  },
};
