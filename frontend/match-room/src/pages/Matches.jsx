import { Heart, MapPin, MessageCircle, UserRound } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import ProfileAvatar from "../components/ProfileAvatar";
import VerificationBadges from "../components/VerificationBadges";
import Button from "../components/ui/Button";
import { useAuth } from "../hooks/useAuth";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { matchingService } from "../services/matchingService";
import {
  readPrivateSnapshot,
  savePrivateSnapshot,
} from "../services/offlineAccessService";

function displayName(user) {
  return (
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
    "Usuario de Match Room"
  );
}
function location(profile) {
  return (
    profile?.preferredZones?.map((zone) => zone.name).join(", ") ||
    profile?.city?.name ||
    "Ubicación sin especificar"
  );
}

function PendingCard({ item, sent, onRespond, responding }) {
  const profile = item.profile;
  const name = displayName(profile);
  return (
    <article className="rounded-3xl border border-line/70 bg-white p-5 shadow-sm">
      <div className="flex items-start gap-4">
        <ProfileAvatar name={name} photoViewUrl={profile?.photoViewUrl} size="size-14" />
        <div className="min-w-0 flex-1">
          <span className="inline-flex items-center gap-1 rounded-full bg-brand-100 px-2.5 py-1 text-xs font-semibold text-brand-700">
            <Heart size={12} aria-hidden="true" />
            {sent ? "Esperando respuesta" : "Interesado en ti"}
          </span>
          <h3 className="mt-2 truncate font-display text-xl font-semibold">
            {name}
            {Number.isFinite(profile?.age) ? `, ${profile.age}` : ""}
          </h3>
          <VerificationBadges
            compact
            emailVerified={profile?.emailVerified}
            identityVerified={profile?.identityVerified}
          />
          <p className="mt-1 text-sm text-muted">
            {profile?.occupation || "Ocupación sin especificar"}
          </p>
          <p className="mt-1 flex items-center gap-1 text-sm text-muted">
            <MapPin size={14} />
            {location(profile)}
          </p>
        </div>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <Link
          to={`/explorar/${profile.userId}`}
          className="inline-flex items-center justify-center rounded-xl border border-line px-4 py-2.5 text-sm font-semibold text-brand-700 hover:bg-brand-50"
        >
          Ver perfil
        </Link>
        {sent ? (
          <span className="rounded-xl bg-brand-50 px-3 py-2.5 text-center text-sm text-muted">
            Esperando respuesta
          </span>
        ) : (
          <Button
            disabled={responding === profile.userId}
            onClick={() => onRespond(profile.userId)}
          >
            {responding === profile.userId
              ? "Guardando…"
              : "Corresponder interés"}
          </Button>
        )}
      </div>
    </article>
  );
}

export default function Matches() {
  const { user } = useAuth();
  const online = useOnlineStatus();
  const [matches, setMatches] = useState([]);
  const [received, setReceived] = useState([]);
  const [sent, setSent] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [removing, setRemoving] = useState("");
  const [responding, setResponding] = useState("");

  const fetchConnections = useCallback(
    () =>
      Promise.all([
        matchingService.matches({ status: "active", limit: 50 }),
        matchingService.receivedInterests({ limit: 50 }),
        matchingService.sentInterests({ limit: 50 }),
      ]),
    [],
  );

  const load = useCallback(async () => {
    const [matchResponse, receivedResponse, sentResponse] =
      await fetchConnections();
    setMatches(
      (matchResponse.data ?? []).filter(
        (item) => item.otherUser?.userId !== user?.id,
      ),
    );
    setReceived(
      (receivedResponse.data ?? []).filter(
        (item) => item.profile?.userId !== user?.id,
      ),
    );
    setSent(
      (sentResponse.data ?? []).filter(
        (item) => item.profile?.userId !== user?.id,
      ),
    );
  }, [fetchConnections, user?.id]);

  useEffect(() => {
    let active = true;
    let recoveredLocally = false;
    const applySnapshot = (snapshot) => {
      if (!active || !snapshot) return false;
      const stored = snapshot.value;
      setMatches(
        (stored.matches ?? []).filter(
          (item) => item.otherUser?.userId !== user?.id,
        ),
      );
      setReceived(
        (stored.received ?? []).filter(
          (item) => item.profile?.userId !== user?.id,
        ),
      );
      setSent(
        (stored.sent ?? []).filter((item) => item.profile?.userId !== user?.id),
      );
      setNotice(
        `Información descargada · ${new Date(snapshot.updatedAt).toLocaleString("es-MX")}`,
      );
      recoveredLocally = true;
      return true;
    };
    const readLocal = () =>
      user?.id
        ? readPrivateSnapshot(user.id, "matches")
            .then(applySnapshot)
            .catch(() => false)
        : Promise.resolve(false);
    if (!online) {
      readLocal()
        .then((found) => {
          if (active && !found)
            setError("No hay matches descargados en este dispositivo.");
        })
        .finally(() => active && setLoading(false));
      return () => {
        active = false;
      };
    }
    void (async () => {
      await readLocal();
      if (active) setLoading(false);
      try {
        const [matchResponse, receivedResponse, sentResponse] =
          await fetchConnections();
        if (!active) return;
        const stored = {
          matches: matchResponse.data ?? [],
          received: receivedResponse.data ?? [],
          sent: sentResponse.data ?? [],
        };
        setMatches(
          stored.matches.filter((item) => item.otherUser?.userId !== user?.id),
        );
        setReceived(
          stored.received.filter((item) => item.profile?.userId !== user?.id),
        );
        setSent(
          stored.sent.filter((item) => item.profile?.userId !== user?.id),
        );
        if (user?.id)
          void savePrivateSnapshot(user.id, "matches", stored).catch(() => {});
      } catch (requestError) {
        if (active && !recoveredLocally)
          setError(requestError.message || "No pudimos cargar tus conexiones.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [fetchConnections, online, user?.id]);

  const unmatch = async (matchId) => {
    setRemoving(matchId);
    setError("");
    try {
      await matchingService.unmatch(matchId);
      await load();
    } catch (requestError) {
      setError(requestError.message || "No pudimos deshacer el match.");
    } finally {
      setRemoving("");
    }
  };
  const respond = async (userId) => {
    setResponding(userId);
    setError("");
    setNotice("");
    try {
      const result = await matchingService.setInterest(userId);
      await load();
      setNotice(
        result.matched
          ? "¡Es un match! Ahora pueden comenzar a conversar."
          : "Interés enviado.",
      );
    } catch (requestError) {
      setError(requestError.message || "No pudimos corresponder el interés.");
    } finally {
      setResponding("");
    }
  };

  return (
    <div>
      <header>
        <p className="text-xs font-semibold tracking-wide text-brand-500 uppercase">
          Mis matches
        </p>
        <h1 className="mt-2 font-display text-2xl leading-tight font-semibold sm:text-3xl lg:text-4xl">
          Conectar se siente bien.
        </h1>
        <p className="mt-2 text-[15px] text-muted">
          Distingue intereses pendientes de coincidencias creadas por interés
          mutuo.
        </p>
      </header>
      {error && (
        <p
          role="alert"
          className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-700"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="mt-5 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800"
        >
          {notice}
        </p>
      )}
      {loading ? (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {[1, 2].map((item) => (
            <div
              key={item}
              className="h-44 animate-pulse rounded-3xl bg-brand-100"
            />
          ))}
        </div>
      ) : (
        <div className="mt-6 flex flex-col gap-8">
          <section>
            <div className="mb-4">
              <h2 className="font-display text-xl font-semibold">
                Interesados en ti
              </h2>
              <p className="mt-1 text-sm text-muted">
                Personas que esperan tu respuesta.
              </p>
            </div>
            {received.length ? (
              <div className="grid gap-4 md:grid-cols-2">
                {received.map((item) => (
                  <PendingCard
                    key={item.profile.userId}
                    item={item}
                    onRespond={respond}
                    responding={responding}
                  />
                ))}
              </div>
            ) : (
              <p className="rounded-2xl border border-dashed border-line bg-white p-5 text-sm text-muted">
                Aún no tienes intereses pendientes.
              </p>
            )}
          </section>
          <section>
            <div className="mb-4">
              <h2 className="font-display text-xl font-semibold">
                Intereses enviados
              </h2>
              <p className="mt-1 text-sm text-muted">
                Perfiles que todavía no han correspondido.
              </p>
            </div>
            {sent.length ? (
              <div className="grid gap-4 md:grid-cols-2">
                {sent.map((item) => (
                  <PendingCard
                    key={item.profile.userId}
                    item={item}
                    sent
                    onRespond={respond}
                    responding={responding}
                  />
                ))}
              </div>
            ) : (
              <p className="rounded-2xl border border-dashed border-line bg-white p-5 text-sm text-muted">
                No tienes intereses pendientes de respuesta.
              </p>
            )}
          </section>
          <section>
            <div className="mb-4">
              <h2 className="font-display text-xl font-semibold">
                Mis matches
              </h2>
              <p className="mt-1 text-sm text-muted">
                Coincidencias confirmadas por ambas personas.
              </p>
            </div>
            {matches.length ? (
              <div className="grid gap-4 md:grid-cols-2">
                {matches.map((match) => {
                  const name = displayName(match.otherUser);
                  return (
                    <article
                      key={match.id}
                      className="rounded-3xl border border-line/70 bg-white p-5 shadow-sm"
                    >
                      <div className="flex items-center gap-4">
                        <ProfileAvatar name={name} photoViewUrl={match.otherUser?.photoViewUrl} size="size-14" />
                        <div className="min-w-0 flex-1">
                          <span className="inline-flex items-center gap-1 rounded-full bg-brand-100 px-2.5 py-1 text-xs font-semibold text-brand-700">
                            <Heart size={12} />
                            Interés mutuo
                          </span>
                          <h3 className="mt-2 truncate font-display text-xl font-semibold">
                            {name}
                          </h3>
                          <VerificationBadges
                            compact
                            emailVerified={match.otherUser?.emailVerified}
                            identityVerified={match.otherUser?.identityVerified}
                          />
                          <p className="mt-1 text-sm text-muted">
                            Match creado el{" "}
                            {new Date(match.matchedAt).toLocaleDateString(
                              "es-MX",
                            )}
                          </p>
                        </div>
                      </div>
                      <div className="mt-5 grid grid-cols-2 gap-3">
                        {match.conversationId ? (
                          <Link
                            to={`/mensajes/${match.conversationId}`}
                            className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white"
                          >
                            <MessageCircle size={16} />
                            Conversar
                          </Link>
                        ) : (
                          <span className="rounded-xl bg-brand-50 px-3 py-2 text-center text-sm text-muted">
                            Conversación no disponible
                          </span>
                        )}
                        <Button
                          variant="secondary"
                          disabled={removing === match.id}
                          onClick={() => unmatch(match.id)}
                        >
                          {removing === match.id
                            ? "Actualizando…"
                            : "Deshacer match"}
                        </Button>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <section className="grid place-items-center rounded-3xl border border-dashed border-line bg-white px-6 py-12 text-center">
                <UserRound size={28} className="text-brand-700" />
                <h3 className="mt-4 font-display text-xl font-semibold">
                  Aún no tienes matches
                </h3>
                <p className="mt-1 max-w-md text-sm text-muted">
                  Cuando ambos correspondan un interés, podrán conversar aquí.
                </p>
                <Link
                  to="/explorar"
                  className="mt-4 text-sm font-semibold text-brand-700 hover:underline"
                >
                  Explorar perfiles
                </Link>
              </section>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
