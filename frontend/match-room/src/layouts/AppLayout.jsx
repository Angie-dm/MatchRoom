import { Bell, Building2, CircleHelp, Compass, Download, Heart, MapPin, MessageCircle, Plus, Sparkles, User } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import Avatar from "../components/Avatar";
import Logo from "../components/Logo";
import Button from "../components/ui/Button";
import { useCurrentUser } from "../hooks/useCurrentUser";
import { useInstallPrompt } from "../hooks/useInstallPrompt";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { notificationsService } from "../services/notificationsService";
import { chatService } from "../services/chatService";
import { connectChatSocket, subscribeChatEvents } from "../services/chatSocket";
import { pushService } from "../services/pushService";
import { profileService } from "../services/profileService";
import { mediaService } from "../services/mediaService";

const ROOMIE_NAV = [
  { to: "/explorar", label: "Explorar", icon: Compass },
  { to: "/alojamientos", label: "Alojamientos", icon: Building2 },
  { to: "/matches", label: "Mis matches", icon: Heart },
  { to: "/mensajes", label: "Mensajes", icon: MessageCircle, badge: 2 },
  { to: "/perfil", label: "Mi perfil", icon: User },
];
const LANDLORD_NAV = [
  { to: "/mis-propiedades", label: "Mis propiedades", icon: Building2 },
  { to: "/publicar-anuncio", label: "Publicar anuncio", icon: Plus },
  { to: "/mensajes", label: "Mensajes", icon: MessageCircle, badge: 2 },
  { to: "/perfil", label: "Mi perfil", icon: User },
];
const ACCOUNT_NAV = [
  { to: "/mensajes", label: "Mensajes", icon: MessageCircle, badge: 2 },
  { to: "/perfil", label: "Mi perfil", icon: User },
  { to: "/mi-plan", label: "Mi plan", icon: Sparkles },
];
function navigationFor(activeMode) {
  const primary = activeMode === "landlord" ? LANDLORD_NAV.slice(0, 2) : ROOMIE_NAV.slice(0, 3);
  const label = activeMode === "landlord" ? "OFRECER ALOJAMIENTO" : "BUSCAR ALOJAMIENTO";
  return {
    groups: [{ label, items: primary }, { label: "MI CUENTA", items: ACCOUNT_NAV }],
    mobile: [...primary, ...ACCOUNT_NAV.slice(0, 2)],
    initialRoute: activeMode === "landlord" ? "/mis-propiedades" : "/explorar",
  };
}

const sideLink = ({ isActive }) =>
  `mr-nav-item flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[15px] transition ${
    isActive ? "bg-brand-100 font-semibold text-brand-700" : "font-medium text-muted hover:bg-brand-50 hover:text-ink"
  }`;

const tabLink = ({ isActive }) =>
  `flex min-w-0 flex-col items-center gap-0.5 px-1 py-2 text-[10px] font-medium transition ${
    isActive ? "text-brand-700" : "text-muted"
  }`;

function notificationText(notification) {
  if (notification.data?.event === "interest_received") {
    const name = [notification.data.actorFirstName, notification.data.actorLastName].filter(Boolean).join(" ") || "Alguien";
    return `${name} ha mostrado interés en tu perfil.`;
  }
  if (notification.kind === "new_match") return "Tienes un nuevo match";
  if (notification.kind === "new_message") return "Tienes un mensaje nuevo";
  return "Tienes una actualización";
}

export default function AppLayout() {
  const user = useCurrentUser();
  const online = useOnlineStatus();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { puedeInstalar, instalar } = useInstallPrompt();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [messageUnreadCount, setMessageUnreadCount] = useState(0);
  const [profilePhoto, setProfilePhoto] = useState({ userId: null, url: "" });
  const profilePhotoRequest = useRef(0);
  const profilePhotoUrl = user.isAuthenticated && !user.isDemo && profilePhoto.userId === user.id
    ? profilePhoto.url
    : "";
  const navigation = navigationFor(user.activeMode);
  const desktopGroups = navigation.groups;
  const mobileNav = navigation.mobile;

  useEffect(() => {
    const requestId = ++profilePhotoRequest.current;
    if (!user.isAuthenticated || user.isDemo || !online) return undefined;
    const userId = user.id;
    let active = true;
    const refresh = async () => {
      try {
        const profile = await profileService.me();
        const asset = profile.photoAssetId ? await mediaService.mine(profile.photoAssetId) : null;
        if (active && requestId === profilePhotoRequest.current) {
          setProfilePhoto({ userId, url: asset?.viewUrl || "" });
        }
      } catch {
        if (active && requestId === profilePhotoRequest.current) {
          setProfilePhoto({ userId, url: "" });
        }
      }
    };
    refresh();
    window.addEventListener("matchroom:profile-photo-changed", refresh);
    return () => { active = false; window.removeEventListener("matchroom:profile-photo-changed", refresh); };
  }, [user.id, user.isAuthenticated, user.isDemo, online]);

  useEffect(() => {
    if (!user.isAuthenticated || user.isDemo || !online) return undefined;
    let active = true;
    const refresh = () => notificationsService.list({ limit: 10 }).then((response) => {
      if (active) { setNotifications(response.data ?? []); setUnreadCount(response.unreadCount ?? 0); }
    }).catch(() => {});
    refresh();
    const timer = window.setInterval(refresh, 30_000);
    window.addEventListener("focus", refresh);
    return () => { active = false; window.clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, [user.id, user.isAuthenticated, user.isDemo, online]);

  useEffect(() => {
    if (user.isAuthenticated && !user.isDemo && online) void pushService.listenForForegroundMessages();
  }, [user.isAuthenticated, user.isDemo, online]);

  useEffect(() => {
    if (!user.isAuthenticated || user.isDemo || !online || !user.id) return undefined;
    const socket = connectChatSocket();
    const receive = (event, payload) => {
      if (event !== "message:new" || payload.senderId === user.id) return;
      setMessageUnreadCount((count) => count + 1);
      notificationsService.list({ limit: 10 }).then((response) => {
        setNotifications(response.data ?? []);
        setUnreadCount(response.unreadCount ?? 0);
      }).catch(() => {});
    };
    const unsubscribe = subscribeChatEvents(receive);
    const recover = () => chatService.conversations({ limit: 50 }).then((response) => setMessageUnreadCount((response.data ?? []).reduce((total, conversation) => total + (Number(conversation.unreadCount) || 0), 0))).catch(() => {});
    socket.on("connect", recover);
    window.addEventListener("matchroom:push-message", recover);
    return () => { unsubscribe(); socket.off("connect", recover); window.removeEventListener("matchroom:push-message", recover); };
  }, [user.id, user.isAuthenticated, user.isDemo, online]);

  useEffect(() => {
    if (!user.isAuthenticated || user.isDemo || !online || !user.id) return undefined;
    let active = true;
    const refresh = () => chatService.conversations({ limit: 50 }).then((response) => {
      if (active) setMessageUnreadCount((response.data ?? []).reduce((total, conversation) => total + (Number(conversation.unreadCount) || 0), 0));
    }).catch(() => {});
    refresh();
    window.addEventListener("focus", refresh);
    const timer = window.setInterval(refresh, 30_000);
    return () => { active = false; window.removeEventListener("focus", refresh); window.clearInterval(timer); };
  }, [user.id, user.isAuthenticated, user.isDemo, online]);

  const openNotifications = () => {
    setNotificationsOpen((open) => !open);
    if (!notificationsOpen) notificationsService.list({ limit: 10 }).then((response) => { setNotifications(response.data ?? []); setUnreadCount(response.unreadCount ?? 0); }).catch(() => {});
  };
  const readNotification = async (notification) => {
    try {
      if (!notification.readAt) await notificationsService.markRead(notification.id);
      setNotifications((items) => items.map((item) => item.id === notification.id ? { ...item, readAt: new Date().toISOString() } : item));
      setUnreadCount((count) => notification.readAt ? count : Math.max(0, count - 1));
      setNotificationsOpen(false);
      const conversationId = notification.data?.conversationId;
      const profileUserId = notification.data?.actorUserId ?? notification.data?.otherUserId;
      if (conversationId) navigate(`/mensajes/${conversationId}`);
      else if (profileUserId) navigate(`/explorar/${profileUserId}`);
    } catch { /* keep the notification unread if the server rejects the change */ }
  };

  return (
    <div className="min-h-dvh bg-canvas lg:grid lg:grid-cols-[256px_1fr]">
      {/* Barra lateral (escritorio) */}
      <aside className="hidden border-r border-line/60 bg-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:gap-6 lg:p-5">
        <Logo />
        <nav aria-label="Principal" className="flex flex-col gap-1">
          {desktopGroups.map((group) => <div key={group.label} className="mb-3 last:mb-0"><p className="px-3.5 pb-1 text-[10px] font-bold tracking-wide text-muted">{group.label}</p>{group.items.map(({ to, label, icon: Icon, badge }) => {
            const currentBadge = label === "Mensajes" ? messageUnreadCount : badge;
            return (
            <NavLink key={to} to={to} className={sideLink}>
              <Icon size={19} aria-hidden="true" />
              {label}
              {currentBadge > 0 && (
                <span className="ml-auto grid min-w-5 place-items-center rounded-full bg-brand-500 px-1.5 text-[11px] font-semibold text-white">
                  {currentBadge > 9 ? "9+" : currentBadge}
                </span>
              )}
            </NavLink>
            );
          })}</div>)}
        </nav>
        {user.activeMode === "landlord" && <Button icon={Plus} onClick={() => navigate("/publicar-anuncio")}>Publicar anuncio</Button>}

        <div className="mt-auto flex flex-col gap-3">
          <div className="flex items-center gap-3 rounded-2xl border border-line/70 bg-brand-50/60 p-3">
            <Avatar name={user.nombre} src={profilePhotoUrl} />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{user.nombre}</p>
              <p className="text-xs text-muted">Mi espacio personal</p>
            </div>
          </div>
          <a href="#" className="flex items-center gap-2 px-2 text-sm text-muted transition hover:text-brand-700">
            <CircleHelp size={16} aria-hidden="true" />
            Ayuda y seguridad
          </a>
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        {user.isDemo && (
          <div role="status" className="bg-brand-700 px-4 py-2 text-center text-xs font-semibold text-white">
            Modo demostración offline · No se usa ninguna sesión del servidor
          </div>
        )}
        {/* Barra superior: respeta el notch en la app instalada */}
        <header className="sticky top-0 z-20 flex h-[calc(4rem+env(safe-area-inset-top))] items-center justify-between gap-3 border-b border-line/60 bg-white/85 px-4 pt-[env(safe-area-inset-top)] backdrop-blur sm:px-8">
          <Logo className="lg:hidden" />
          <p className="hidden items-center gap-2 text-sm font-medium lg:flex">
            <MapPin size={16} className="text-brand-500" aria-hidden="true" />
            {user.ciudad}
          </p>
          <div className="flex items-center gap-2 sm:gap-3">
            <span className="hidden text-sm text-muted xl:block">Tu próximo hogar empieza aquí</span>
            {puedeInstalar && (
              <button
                type="button"
                onClick={instalar}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-100 px-3 text-sm font-semibold text-brand-700 transition hover:bg-brand-500 hover:text-white active:scale-95"
              >
                <Download size={16} aria-hidden="true" />
                <span className="hidden sm:inline">Instalar app</span>
                <span className="sr-only sm:hidden">Instalar app</span>
              </button>
            )}
            <div className="relative">
            <button
              type="button"
              aria-label="Notificaciones"
              aria-expanded={notificationsOpen}
              onClick={openNotifications}
              className="relative grid size-10 place-items-center rounded-xl text-muted transition hover:bg-brand-50 hover:text-ink"
            >
              <Bell size={20} aria-hidden="true" />
              {unreadCount > 0 && <span className="absolute top-2 right-1.5 grid min-w-4 place-items-center rounded-full bg-pink-500 px-1 text-[10px] font-semibold text-white ring-2 ring-white">{unreadCount > 9 ? "9+" : unreadCount}</span>}
            </button>
            {notificationsOpen && <section className="absolute right-0 z-40 mt-2 w-80 overflow-hidden rounded-2xl border border-line bg-white shadow-xl"><div className="flex items-center justify-between border-b border-line/60 px-4 py-3"><h2 className="font-semibold">Notificaciones</h2><span className="text-xs text-muted">{unreadCount ? `${unreadCount} sin leer` : "Al día"}</span></div><ul className="max-h-80 overflow-y-auto">{notifications.length ? notifications.map((notification) => <li key={notification.id}><button type="button" onClick={() => readNotification(notification)} className={`w-full border-b border-line/50 px-4 py-3 text-left text-sm hover:bg-brand-50 ${notification.readAt ? "text-muted" : "bg-brand-50/60 font-semibold text-ink"}`}><p>{notificationText(notification)}</p><p className="mt-1 text-xs text-muted">{new Date(notification.createdAt).toLocaleString("es-MX")}</p></button></li>) : <li className="px-4 py-8 text-center text-sm text-muted">No tienes notificaciones.</li>}</ul></section>}
            </div>
            <Avatar name={user.nombre} src={profilePhotoUrl} />
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-28 sm:px-8 lg:pb-12">
          <div key={`${pathname}:${user.id ?? "anonymous"}`} className="animate-fade-in">
            <Outlet />
          </div>
          <footer className="mt-8 flex flex-wrap gap-x-5 gap-y-2 border-t border-line/60 pt-5 text-xs text-muted">
            <Link to="/aviso-de-privacidad" className="font-medium hover:text-brand-700 hover:underline">Aviso de Privacidad</Link>
            <Link to="/terminos-y-condiciones" className="font-medium hover:text-brand-700 hover:underline">Términos y Condiciones</Link>
          </footer>
        </main>
      </div>

      {/* Navegación inferior (celular) */}
      <nav
        aria-label="Principal"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line/60 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        {mobileNav.map(({ to, label, icon: Icon, badge }) => {
          const currentBadge = label === "Mensajes" ? messageUnreadCount : badge;
          return (
          <NavLink key={to} to={to} className={tabLink}>
            {({ isActive }) => (
              <>
                <span className={`relative grid h-7 w-12 place-items-center rounded-full transition ${isActive ? "bg-brand-100" : ""}`}>
                  <Icon size={20} aria-hidden="true" />
                  {currentBadge > 0 && (
                    <span className="absolute top-0 right-1 grid size-4 place-items-center rounded-full bg-brand-500 text-[10px] font-semibold text-white">
                      {currentBadge > 9 ? "9+" : currentBadge}
                    </span>
                  )}
                </span>
                <span className="max-w-full truncate">{label}</span>
              </>
            )}
          </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
