import { profileService } from "./profileService";
import { propertyService } from "./propertyService";
import { updateAppShellMetadata } from "./appShellStorage";
import { matchingService } from "./matchingService";
import { chatService } from "./chatService";
import { notificationsService } from "./notificationsService";
import { savePrivateSnapshot } from "./offlineAccessService";

// Downloads only bounded, public data. It never touches profiles, sessions,
// conversations or write operations, so it remains safe for a shared browser.
export async function preparePublicOfflineContent(onProgress = () => {}) {
  onProgress({ phase: "catalogs", message: "Guardando catálogos…" });
  const [cities, amenities] = await Promise.all([
    profileService.cities(),
    profileService.amenities(),
  ]);

  onProgress({ phase: "properties", message: "Guardando alojamientos públicos…" });
  const properties = await propertyService.search({ limit: 50 });

  const preparedAt = Date.now();
  updateAppShellMetadata({
    publicOfflinePreparedAt: preparedAt,
    publicOfflineCounts: {
      cities: cities.length,
      amenities: amenities.length,
      properties: properties?.data?.length ?? 0,
    },
  });
  onProgress({ phase: "complete", message: "Aplicación preparada para uso sin conexión." });

  return {
    preparedAt,
    cities: cities.length,
    amenities: amenities.length,
    properties: properties?.data?.length ?? 0,
  };
}

// Private data is fetched only for the current authenticated account and is
// scoped by account in IndexedDB. It is never used as a server credential.
export async function preparePrivateOfflineContent(userId, onProgress = () => {}) {
  const errors = [];
  const save = async (key, value) => savePrivateSnapshot(userId, key, value);
  const attempt = async (name, work) => {
    try { return await work(); } catch (error) { errors.push({ name, message: error.message || "No disponible" }); return null; }
  };

  onProgress({ phase: "profile", message: "Guardando perfil y preferencias…" });
  const profile = await attempt("perfil", () => profileService.me());
  const completeness = await attempt("completitud", () => profileService.completeness());
  if (profile) await save("profile", { ...profile, completenessPct: completeness?.completenessPct ?? profile.completenessPct ?? 0 });

  onProgress({ phase: "explore", message: "Guardando perfiles y matches autorizados…" });
  const [roommates, matches, received, sent] = await Promise.all([
    attempt("explorar", () => matchingService.roommates({ limit: 50 })),
    attempt("matches", () => matchingService.matches({ status: "active", limit: 50 })),
    attempt("intereses recibidos", () => matchingService.receivedInterests({ limit: 50 })),
    attempt("intereses enviados", () => matchingService.sentInterests({ limit: 50 })),
  ]);
  if (roommates) await save("explore:roommates", roommates.data ?? []);
  // Never replace a usable offline snapshot with empty arrays caused only by
  // a temporary API failure.
  if (matches || received || sent) {
    await save("matches", { matches: matches?.data ?? [], received: received?.data ?? [], sent: sent?.data ?? [] });
  }

  onProgress({ phase: "messages", message: "Guardando conversaciones y mensajes recientes…" });
  const conversations = await attempt("conversaciones", () => chatService.conversations({ limit: 50 }));
  if (conversations) {
    const items = conversations.data ?? [];
    await save("chat:conversations", items);
    for (const conversation of items.slice(0, 10)) {
      const [detail, history] = await Promise.all([
        attempt(`conversación ${conversation.id}`, () => chatService.conversation(conversation.id)),
        attempt(`mensajes ${conversation.id}`, () => chatService.messages(conversation.id, { limit: 100 })),
      ]);
      if (detail && history) await save(`chat:conversation:${conversation.id}`, { conversation: detail, messages: (history.data ?? []).slice(-200) });
    }
  }

  onProgress({ phase: "properties", message: "Guardando propiedades y notificaciones…" });
  const [properties, notifications] = await Promise.all([
    attempt("propiedades", () => propertyService.mine({ limit: 100 })),
    attempt("notificaciones", () => notificationsService.list({ limit: 50 })),
  ]);
  if (properties) await save("properties:mine", properties.data ?? []);
  if (notifications) await save("notifications", notifications.data ?? []);

  return {
    errors,
    counts: {
      profile: profile ? 1 : 0,
      roommates: roommates?.data?.length ?? 0,
      matches: matches?.data?.length ?? 0,
      conversations: conversations?.data?.length ?? 0,
      properties: properties?.data?.length ?? 0,
      notifications: notifications?.data?.length ?? 0,
    },
  };
}
