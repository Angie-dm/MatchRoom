import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { authService } from "../services/authService";
import { AuthContext } from "./authCtx";
import { clearOnboardingDraft } from "../utils/onboardingStorage";
import { sessionIdentity } from "../utils/authIdentity";
import { disconnectChatSocket } from "../services/chatSocket";
import { pushService } from "../services/pushService";
import { clearOfflineAccess } from "../services/offlineAccessService";
import { preparePrivateOfflineContent, preparePublicOfflineContent } from "../services/offlinePreparationService";
import {
  clearDemoSession,
  DEMO_USER,
  hasDemoSession,
  isDemoAvailable,
  startDemoSession,
} from "../utils/demoSession";

export function AuthProvider({ children }) {
  const demoAvailable = isDemoAvailable();
  const initialDemo = demoAvailable && hasDemoSession();
  const [user, setUser] = useState(() => initialDemo ? DEMO_USER : null);
  const [status, setStatus] = useState(() => initialDemo ? "demo" : (demoAvailable ? "anonymous" : "loading"));
  const sessionAttempt = useRef(0);
  const currentUser = useRef(user);

  useEffect(() => {
    currentUser.current = user;
  }, [user]);

  const refreshSession = useCallback(async () => {
    const attempt = ++sessionAttempt.current;
    if (demoAvailable && hasDemoSession()) {
      setUser(DEMO_USER);
      setStatus("demo");
      return DEMO_USER;
    }
    if (demoAvailable) {
      setUser(null);
      setStatus("anonymous");
      return null;
    }
    if (!navigator.onLine) {
      if (!user) setStatus("unavailable");
      return user || null;
    }
    if (!user) setStatus("loading");
    try {
      const response = await authService.me();
      const sessionUser = sessionIdentity(response);
      if (!sessionUser) throw new Error("Invalid session response");
      if (attempt !== sessionAttempt.current) return null;
      setUser(sessionUser);
      setStatus("authenticated");
      return sessionUser;
    } catch (error) {
      if (attempt !== sessionAttempt.current) return null;
      if (error.status === 401) {
        setUser(null);
        setStatus("anonymous");
        return null;
      }
      // A temporary timeout or an idle Render instance must not erase a
      // session that was already validated in this browser.
      if (!user) setStatus("unavailable");
      return user || null;
    }
  }, [demoAvailable, user]);

  const applySessionUser = useCallback((response) => {
    const sessionUser = sessionIdentity(response);
    if (!sessionUser) throw new Error("Respuesta de sesión inválida");
    setUser(sessionUser);
    setStatus("authenticated");
    return sessionUser;
  }, []);

  const startDemo = useCallback(() => {
    if (!demoAvailable) return false;
    startDemoSession();
    setUser(DEMO_USER);
    setStatus("demo");
    return true;
  }, [demoAvailable]);

  const restartDemo = useCallback(() => {
    if (!demoAvailable) return false;
    clearOnboardingDraft();
    startDemoSession();
    setUser(DEMO_USER);
    setStatus("demo");
    return true;
  }, [demoAvailable]);

  const logout = useCallback(async () => {
    if (status === "demo") {
      disconnectChatSocket();
      clearDemoSession();
      clearOnboardingDraft(DEMO_USER.id);
      setUser(null);
      setStatus("anonymous");
      return;
    }
    let remoteError = null;
    // Best effort before the session is invalidated: this prevents a shared
    // browser from retaining the previous account's FCM token.
    await pushService.disable().catch(() => {});
    try { await authService.logout(); } catch (error) { remoteError = error; }
    disconnectChatSocket();
    clearOnboardingDraft(user?.id);
    await clearOfflineAccess(user?.id);
    setUser(null);
    setStatus("anonymous");
    if (remoteError && remoteError.status !== 401) return { remoteInvalidated: false };
    return { remoteInvalidated: true };
  }, [status, user?.id]);

  useEffect(() => {
    let mounted = true;
    const attempt = ++sessionAttempt.current;
    if (demoAvailable) return () => { mounted = false; };
    if (!navigator.onLine) {
      Promise.resolve().then(() => { if (mounted && !currentUser.current) setStatus("unavailable"); });
      return () => { mounted = false; };
    }
    authService.me()
      .then((response) => {
        if (!mounted || attempt !== sessionAttempt.current) return;
        const sessionUser = sessionIdentity(response);
        if (!sessionUser) throw new Error("Invalid session response");
        setUser(sessionUser);
        setStatus("authenticated");
      })
      .catch(async (error) => {
        if (!mounted || attempt !== sessionAttempt.current) return;
        if (error.status === 401) {
          setUser(null);
          if (mounted) setStatus("anonymous");
          return;
        }
        if (mounted && !currentUser.current) setStatus("unavailable");
      });
    return () => { mounted = false; };
  }, [demoAvailable]);

  useEffect(() => {
    if (status !== "authenticated" || !user?.id || !navigator.onLine) return undefined;
    let active = true;
    void (async () => {
      await preparePublicOfflineContent().catch(() => {});
      if (active) await preparePrivateOfflineContent(user.id).catch(() => {});
    })();
    return () => { active = false; };
  }, [status, user?.id]);

  const value = useMemo(() => ({
    user,
    status,
    refreshSession,
    applySessionUser,
    logout,
    startDemo,
    restartDemo,
    isDemo: status === "demo",
    isDemoAvailable: demoAvailable,
  }), [user, status, refreshSession, applySessionUser, logout, startDemo, restartDemo, demoAvailable]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
