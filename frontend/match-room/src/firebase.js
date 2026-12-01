import { getApp, getApps, initializeApp } from "firebase/app";
import { getMessaging, isSupported } from "firebase/messaging";

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const firebaseConfigured = () => Object.values(config).every(Boolean)
  && Boolean(import.meta.env.VITE_FIREBASE_VAPID_KEY);

export async function messagingClient() {
  if (!firebaseConfigured() || !(await isSupported())) return null;
  const app = getApps().length ? getApp() : initializeApp(config);
  return getMessaging(app);
}
