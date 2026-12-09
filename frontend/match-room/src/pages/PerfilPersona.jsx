import {
  ArrowLeft,
  Ban,
  Briefcase,
  Check,
  Coffee,
  Flag,
  Heart,
  MapPin,
  MessageCircle,
  Moon,
  PawPrint,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import ProfileAvatar from "../components/ProfileAvatar";
import VerificationBadges from "../components/VerificationBadges";
import Button from "../components/ui/Button";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import { matchingService } from "../services/matchingService";
import { profileService } from "../services/profileService";
import { safetyService } from "../services/safetyService";

const labels = {
  morning: "Mañana",
  afternoon: "Tarde",
  night: "Noche",
  remote: "Trabajo remoto",
  flexible: "Flexible",
  early: "Temprano",
  regular: "Regular",
  late: "Tarde o noche",
  never: "Nunca",
  rare: "Poco frecuentes",
  sometimes: "A veces",
  often: "Frecuentes",
  accept: "Acepto",
  reject: "No acepto",
  indifferent: "Me es indiferente",
  join_existing_home: "Integrarme a un hogar existente",
  find_place_together: "Buscar vivienda juntos",
  any: "Flexible",
  roommate: "Busca roomie",
  housing: "Busca vivienda",
  both: "Busca roomie y vivienda",
};
const label = (value) =>
  value === true
    ? "Sí"
    : value === false
      ? "No"
      : (labels[value] ?? value ?? "Sin especificar");
const money = (value) =>
  Number.isFinite(Number(value))
    ? `$${Number(value).toLocaleString("es-MX")} MXN`
    : "Sin especificar";
const date = (value) =>
  value
    ? new Date(`${value}T12:00:00`).toLocaleDateString("es-MX")
    : "Sin especificar";
const nameOf = (profile) =>
  [profile?.firstName, profile?.lastName].filter(Boolean).join(" ") ||
  "Perfil sin nombre";

function interestErrorMessage(error) {
  if (
    error?.status === 400 &&
    error.message === "Daily interest limit reached (20)"
  ) {
    return "Has alcanzado el límite diario de 20 intereses.";
  }
  if (error?.status !== 403)
    return error?.message || "No pudimos registrar tu interés.";
  if (error.message === "An active account with a verified email is required") {
    return "Necesitas verificar tu correo electrónico para mostrar interés.";
  }
  if (/email/i.test(error.message || ""))
    return "Necesitas verificar tu correo electrónico para mostrar interés.";
  if (/active/i.test(error.message || ""))
    return "Tu cuenta todavía no está activa.";
  return "No tienes permiso para mostrar interés en este momento.";
}

function profileErrorMessage(error) {
  if (error?.status === 404) {
    return "Este perfil no está disponible para tu cuenta.";
  }
  if (error?.status === 401) {
    return "Tu sesión expiró. Inicia sesión nuevamente.";
  }
  if (error?.status === 403) {
    return "No tienes permiso para consultar este perfil.";
  }
  return (
    error?.message ||
    "No pudimos cargar este perfil. Comprueba tu conexión e inténtalo de nuevo."
  );
}

function compatibility(profile, own) {
  if (!own || !profile) return null;
  const target = profile.lifestyle ?? {};
  const mine = own.lifestyle ?? {};
  const targetHousing = profile.housingPreferences ?? {};
  const mineHousing = own.housingPreferences ?? {};
  const checks = [
    [target.workSchedule, mine.workSchedule, "Comparten un horario compatible"],
    [
      target.sleepSchedule,
      mine.sleepSchedule,
      "Tienen horarios de descanso parecidos",
    ],
    [target.smokes, mine.smokes, "Coinciden sobre fumar"],
    [target.hasPets, mine.hasPets, "Coinciden sobre mascotas"],
    [
      target.visitsFrequency,
      mine.visitsFrequency,
      "Tienen expectativas similares sobre visitas",
    ],
    [
      targetHousing.propertyType,
      mineHousing.propertyType,
      "Buscan un tipo de vivienda similar",
    ],
  ].filter(
    ([first, second]) =>
      first !== null &&
      first !== undefined &&
      second !== null &&
      second !== undefined &&
      first !== "" &&
      second !== "",
  );
  const hasCleanliness = (value) =>
    value !== null && value !== undefined && Number.isFinite(Number(value));
  if (
    hasCleanliness(target.cleanlinessLevel) &&
    hasCleanliness(mine.cleanlinessLevel)
  )
    checks.push([
      Math.abs(
        Number(target.cleanlinessLevel) - Number(mine.cleanlinessLevel),
      ) <= 1,
      true,
      "Tienen expectativas de limpieza cercanas",
    ]);
  if (!checks.length) return null;
  const reasons = checks
    .filter(([first, second]) => first === second)
    .map(([, , reason]) => reason);
  return {
    percent: Math.round((reasons.length / checks.length) * 100),
    reasons,
  };
}

export default function PerfilPersona() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [profile, setProfile] = useState(null);
  const [ownProfile, setOwnProfile] = useState(null);
  const [matchConversationId, setMatchConversationId] = useState(null);
  const [error, setError] = useState("");
  const [blocking, setBlocking] = useState(false);
  const [blockDialogOpen, setBlockDialogOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [sendingInterest, setSendingInterest] = useState(false);
  const [interestSent, setInterestSent] = useState(false);
  const [interestMatched, setInterestMatched] = useState(false);
  const [dailyLimitReached, setDailyLimitReached] = useState(false);
  const [chatNotice, setChatNotice] = useState("");

  useEffect(() => {
    let active = true;
    matchingService
      .roommate(id)
      .then((response) => {
        if (active) setProfile(response);
      })
      .catch((requestError) => {
        if (active) setError(profileErrorMessage(requestError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);
  useEffect(() => {
    let active = true;
    Promise.all([
      profileService.me(),
      matchingService.matches({ status: "active", limit: 50 }),
    ])
      .then(([own, matches]) => {
        if (!active) return;
        setOwnProfile(own);
        const existing = (matches.data ?? []).find(
          (match) => match.otherUser?.userId === id,
        );
        setMatchConversationId(existing?.conversationId ?? null);
      })
      .catch(() => {
        if (active) setOwnProfile(null);
      });
    return () => {
      active = false;
    };
  }, [id]);

  const compat = useMemo(
    () => compatibility(profile, ownProfile),
    [profile, ownProfile],
  );
  const showInterest = async () => {
    if (sendingInterest || interestSent || dailyLimitReached) return;
    setSendingInterest(true);
    setError("");
    setChatNotice("");
    try {
      const result = await matchingService.setInterest(id);
      setInterestSent(true);
      setInterestMatched(Boolean(result.matched));
      if (result.conversationId) setMatchConversationId(result.conversationId);
    } catch (requestError) {
      const message = interestErrorMessage(requestError);
      setError(message);
      if (
        requestError?.status === 400 &&
        requestError.message === "Daily interest limit reached (20)"
      )
        setDailyLimitReached(true);
    } finally {
      setSendingInterest(false);
    }
  };
  const openChat = () => {
    if (matchConversationId) {
      navigate(`/mensajes/${matchConversationId}`);
      return;
    }
    setChatNotice(
      "Para iniciar una conversación, ambos deben mostrar interés.",
    );
  };

  if (loading)
    return (
      <div
        className="h-80 animate-pulse rounded-3xl bg-brand-100"
        aria-busy="true"
      />
    );
  if (error && !profile)
    return (
      <div className="grid place-items-center py-24 text-center">
        <h1 className="font-display text-2xl font-semibold">
          No encontramos este perfil
        </h1>
        <p className="mt-2 text-sm text-muted">{error}</p>
        <Link
          to="/explorar"
          className="mt-5 text-sm font-semibold text-brand-700 hover:underline"
        >
          Volver a Explorar
        </Link>
      </div>
    );

  const name = nameOf(profile);
  const blockUser = async () => {
    if (!profile?.userId || blocking) return;
    setBlocking(true);
    setError("");
    try {
      await safetyService.block(profile.userId);
      setBlockDialogOpen(false);
      navigate("/explorar", { replace: true });
    } catch (requestError) {
      setError(requestError.message || "No pudimos bloquear a este usuario.");
    } finally { setBlocking(false); }
  };
  const housing = profile.housingPreferences ?? {};
  const lifestyle = profile.lifestyle ?? {};
  const zones =
    profile.preferredZones?.map((zone) => zone.name).join(", ") ||
    profile.city?.name ||
    "Ubicación sin especificar";
  const tags = [
    label(profile.lookingFor),
    lifestyle.workSchedule && label(lifestyle.workSchedule),
    lifestyle.cleanlinessLevel && `Limpieza ${lifestyle.cleanlinessLevel}/5`,
  ].filter(Boolean);
  const habits = [
    ["Horario", label(lifestyle.workSchedule), Briefcase],
    ["Descanso", label(lifestyle.sleepSchedule), Moon],
    ["Limpieza", label(lifestyle.cleanlinessLevel), Sparkles],
    ["Mascotas", label(lifestyle.hasPets), PawPrint],
    ["Visitas", label(lifestyle.visitsFrequency), Users],
    ["Fumar", label(lifestyle.smokes), Coffee],
  ];

  return (
    <div className="animate-fade-up">
      <Link
        to="/explorar"
        className="inline-flex items-center gap-2 text-sm text-muted transition hover:text-brand-700"
      >
        <ArrowLeft size={16} />
        Volver a Explorar
      </Link>
      <VerificationBadges
        emailVerified={profile.emailVerified}
        identityVerified={profile.identityVerified}
      />
      <section className="mt-4 grid gap-5 sm:grid-cols-[176px_1fr] sm:gap-7">
        <div className="grid h-56 place-items-center overflow-hidden rounded-3xl bg-linear-to-br from-brand-500 to-fuchsia-400 sm:h-44">
          <ProfileAvatar
            name={name}
            photoViewUrl={profile.photoViewUrl}
            size="size-full"
            rectangular
            className="bg-white/20 text-5xl"
          />
        </div>
        <div>
          <h1 className="font-display text-3xl font-semibold sm:text-4xl">
            {name}
            {Number.isFinite(profile.age) ? `, ${profile.age}` : ""}
          </h1>
          <p className="mt-1 text-[15px] text-muted">
            {profile.occupation || "Ocupación sin especificar"}
            {profile.city?.name ? ` · ${profile.city.name}` : ""}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
            <MapPin size={14} />
            {zones}
          </p>
          <p className="mt-4 max-w-xl text-[15px] text-ink/90">
            {profile.bio || "Esta persona todavía no agregó una presentación."}
          </p>
          <ul className="mt-4 flex flex-wrap gap-2">
            {tags.map((tag, index) => (
              <li
                key={tag}
                className={`rounded-full border px-3.5 py-1.5 text-sm ${index === 0 ? "border-brand-500/50 bg-brand-100 font-semibold text-brand-700" : "border-line bg-white text-muted"}`}
              >
                {tag}
              </li>
            ))}
          </ul>
          <dl className="mt-5 flex flex-wrap gap-x-10 gap-y-3 border-t border-line/60 pt-4">
            <div>
              <dt className="text-xs text-muted">Presupuesto mensual</dt>
              <dd className="font-display text-2xl font-semibold">
                {money(housing.budgetMax)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Fecha de mudanza</dt>
              <dd className="font-display text-xl font-semibold">
                {date(housing.moveInDate)}
              </dd>
            </div>
          </dl>
        </div>
      </section>
      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start">
        <div className="order-2 flex min-w-0 flex-col gap-5 lg:order-1">
          <section className="rounded-3xl border border-line/70 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="font-display text-xl font-semibold">
              Un poco sobre mí
            </h2>
            <p className="mt-3 whitespace-pre-wrap text-[15px] leading-relaxed text-muted">
              {profile.bio || "Sin presentación disponible."}
            </p>
            {profile.preferredAmenities?.length ? (
              <ul className="mt-4 flex flex-wrap gap-2">
                {profile.preferredAmenities.map((amenity) => (
                  <li
                    key={amenity.id}
                    className="inline-flex items-center gap-1.5 rounded-full border border-line bg-brand-50 px-3.5 py-1.5 text-sm text-muted"
                  >
                    <Sparkles size={14} />
                    {amenity.name}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-muted">
                No indicó intereses adicionales.
              </p>
            )}
          </section>
          <section className="rounded-3xl border border-line/70 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="font-display text-xl font-semibold">
              Así se vive conmigo
            </h2>
            <ul className="mt-4 grid gap-4 sm:grid-cols-2">
              {habits.map(([title, value, Icon]) => (
                <li key={title} className="flex items-start gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-100 text-brand-700">
                    <Icon size={18} />
                  </span>
                  <div>
                    <p className="text-xs text-muted">{title}</p>
                    <p className="text-sm font-semibold">{value}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
        <aside className="contents lg:order-2 lg:flex lg:min-w-0 lg:flex-col lg:gap-4">
          <section className="order-1 overflow-hidden rounded-3xl bg-[linear-gradient(150deg,var(--color-brand-500),var(--color-brand-700))] p-6 text-white shadow-xl shadow-brand-500/25">
            {compat ? (
              <>
                <div className="flex items-center gap-4">
                  <p className="font-display text-6xl leading-none font-semibold">
                    {compat.percent}%
                  </p>
                  <p className="text-sm text-white/85">
                    <span className="block font-semibold text-white">
                      {compat.percent >= 80
                        ? "Muy buena compatibilidad"
                        : "Compatibilidad calculada"}
                    </span>
                    con tu forma de vivir
                  </p>
                </div>
                <p className="mt-4 text-sm text-white/80">
                  Resultado calculado únicamente con preferencias compartidas.
                </p>
                {compat.reasons.length ? (
                  <ul className="mt-4 flex flex-col gap-2.5">
                    {compat.reasons.slice(0, 4).map((reason) => (
                      <li
                        key={reason}
                        className="flex items-start gap-2.5 text-sm"
                      >
                        <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-white/20">
                          <Check size={12} />
                        </span>
                        {reason}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-4 text-sm text-white/80">
                    Aún no hay coincidencias suficientes para detallar.
                  </p>
                )}
              </>
            ) : (
              <>
                <p className="font-display text-2xl font-semibold">
                  Compatibilidad pendiente
                </p>
                <p className="mt-2 text-sm text-white/80">
                  Completa tus preferencias para comparar formas de vivir.
                </p>
              </>
            )}
          </section>
          <section className="order-3 flex flex-col gap-3 rounded-3xl border border-line/70 bg-white p-5 shadow-sm">
            <Button icon={MessageCircle} onClick={openChat}>
              Enviar mensaje
            </Button>
            <Button variant="secondary" icon={Ban} disabled={blocking} onClick={() => setBlockDialogOpen(true)}>
              {blocking ? "Bloqueando…" : "Bloquear usuario"}
            </Button>
            <Button
              variant="secondary"
              icon={Heart}
              disabled={sendingInterest || interestSent || dailyLimitReached}
              onClick={showInterest}
            >
              {sendingInterest
                ? "Enviando…"
                : interestMatched
                  ? "Match conseguido"
                  : interestSent
                    ? "Interés enviado"
                    : dailyLimitReached
                      ? "Límite diario alcanzado"
                      : "Mostrar interés"}
            </Button>
            {chatNotice && (
              <p role="status" className="text-center text-xs text-muted">
                {chatNotice}
              </p>
            )}
            {error && (
              <p
                role="alert"
                className="rounded-xl bg-red-50 p-3 text-sm text-red-700"
              >
                {error}
              </p>
            )}
          </section>
          <section className="order-4 flex gap-3 rounded-3xl border border-line/70 bg-brand-100/70 p-5">
            <ShieldCheck size={20} className="mt-0.5 shrink-0 text-brand-700" />
            <div>
              <p className="text-sm font-semibold text-brand-700">
                Tu tranquilidad va primero.
              </p>
              <p className="mt-1 text-sm text-muted">
                Mantén la conversación aquí y conoce el espacio antes de
                transferir dinero.
              </p>
            </div>
          </section>
        </aside>
      </div>
      <ConfirmDialog open={blockDialogOpen} title="Bloquear usuario" description={`Se cerrarán las interacciones con ${name} y se conservará el historial de conversación.`} confirmLabel="Bloquear" busy={blocking} onCancel={() => setBlockDialogOpen(false)} onConfirm={blockUser} />
      <footer className="mt-8 flex flex-col gap-3 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-start gap-2">
          <ShieldCheck size={16} className="mt-0.5 shrink-0 text-brand-500" />
          <span>
            La información de verificación de este perfil no está disponible
            públicamente. Usa tu criterio y mantén la conversación dentro de
            Match Room.
          </span>
        </p>
        <span
          className="inline-flex items-center gap-1.5 self-start text-muted"
          title="El flujo de reportes aún no está disponible en esta pantalla"
        >
          <Flag size={14} />
          Reportar perfil no disponible
        </span>
      </footer>
    </div>
  );
}
