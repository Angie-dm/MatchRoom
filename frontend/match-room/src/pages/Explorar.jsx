import { BedDouble, Heart, Plus, Search, Users } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import ProfileCard from "../components/ProfileCard";
import Button from "../components/ui/Button";
import { useCurrentUser } from "../hooks/useCurrentUser";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { matchingService } from "../services/matchingService";
import { profileService } from "../services/profileService";
import { readPrivateSnapshot, savePrivateSnapshot } from "../services/offlineAccessService";

const gradients = ["from-violet-400 to-brand-500", "from-pink-400 to-brand-500", "from-sky-400 to-violet-500"];
const scheduleLabels = { morning: "Mañana", afternoon: "Tarde", night: "Noche", flexible: "Horario flexible", remote: "Trabajo remoto" };

function toCard(profile, index) {
  const housing = profile.housingPreferences ?? {};
  const lifestyle = profile.lifestyle ?? {};
  return {
    id: profile.userId,
    nombre: [profile.firstName, profile.lastName].filter(Boolean).join(" ") || "Perfil sin nombre",
    edad: profile.age,
    ocupacion: profile.occupation || "Ocupación sin especificar",
    zona: profile.preferredZones?.map((zone) => zone.name).join(", ") || profile.city?.name || "",
    tags: [
      lifestyle.workSchedule ? (scheduleLabels[lifestyle.workSchedule] ?? "Horario sin especificar") : null,
      Number.isFinite(Number(lifestyle.cleanlinessLevel)) ? `Limpieza ${lifestyle.cleanlinessLevel}/5` : null,
    ].filter(Boolean),
    presupuesto: Number(housing.budgetMax),
    emailVerified: Boolean(profile.emailVerified),
    identityVerified: Boolean(profile.identityVerified),
    foto: profile.photoViewUrl || "",
    tono: gradients[index % gradients.length],
  };
}

export default function Explorar() {
  const user = useCurrentUser();
  const online = useOnlineStatus();
  const [tab, setTab] = useState("companeros");
  const [profiles, setProfiles] = useState([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [nextCursor, setNextCursor] = useState(null);
  const [interestIds, setInterestIds] = useState(() => new Set());
  const [sending, setSending] = useState("");
  const [ownProfile, setOwnProfile] = useState(null);
  const [sameCity, setSameCity] = useState(false);

  useEffect(() => {
    let active = true;
    if (!online && user.id) { readPrivateSnapshot(user.id, "explore:roommates").then((snapshot) => { if (!active) return; if (!snapshot) { setError("No hay perfiles descargados en este dispositivo."); return; } setProfiles(snapshot.value ?? []); setNextCursor(null); }).catch(() => active && setError("No pudimos recuperar los perfiles guardados.")).finally(() => active && setLoading(false)); return () => { active = false; }; }
    matchingService.roommates({ cityId: sameCity ? ownProfile?.cityId : undefined, limit: 50 })
      .then((response) => { if (active) { const items = response.data ?? []; setProfiles(items); setNextCursor(response.nextCursor ?? null); if (user.id) void savePrivateSnapshot(user.id, "explore:roommates", items).catch(() => {}); } })
      .catch((requestError) => { if (active) setError(requestError.message || "No pudimos cargar los perfiles."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [sameCity, ownProfile?.cityId, user.id, online]);

  useEffect(() => {
    let active = true;
    if (!online && user.id) { readPrivateSnapshot(user.id, "profile").then((snapshot) => { if (active && snapshot) setOwnProfile(snapshot.value); }).catch(() => {}); return () => { active = false; }; }
    profileService.me().then((response) => { if (active) setOwnProfile(response); }).catch(() => {});
    return () => { active = false; };
  }, [user.id, online]);

  const cards = useMemo(() => profiles.filter((profile) => profile.userId !== user.id).map(toCard), [profiles, user.id]);
  const visible = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return cards.filter((profile) => !normalized || `${profile.nombre} ${profile.zona} ${profile.ocupacion}`.toLowerCase().includes(normalized));
  }, [cards, query]);

  const sendInterest = async (userId) => {
    if (sending || userId === user.id) return;
    setSending(userId); setError("");
    try {
      await matchingService.setInterest(userId);
      setInterestIds((current) => new Set(current).add(userId));
    } catch (requestError) { setError(requestError.message || "No pudimos enviar tu interés."); }
    finally { setSending(""); }
  };

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true); setError("");
    try {
      const response = await matchingService.roommates({ cityId: sameCity ? ownProfile?.cityId : undefined, cursor: nextCursor, limit: 50 });
      setProfiles((current) => [...current, ...(response.data ?? [])]);
      setNextCursor(response.nextCursor ?? null);
    } catch (requestError) {
      setError(requestError.message || "No pudimos cargar más perfiles.");
    } finally { setLoadingMore(false); }
  };

  return <div>
    <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div><p className="text-xs font-semibold tracking-wide text-brand-500 uppercase">Hola, {user.primerNombre}</p><h1 className="mt-2 max-w-xl font-display text-2xl leading-tight font-semibold sm:text-3xl lg:text-4xl">Tu próximo hogar empieza con un buen match.</h1><p className="mt-2 text-[15px] text-muted">Perfiles públicos que respetan las preferencias de privacidad.</p></div>
      <Link to="/publicar-anuncio"><Button icon={Plus} className="self-start">Publicar anuncio</Button></Link>
    </header>
    <div role="tablist" className="mt-6 flex gap-6 border-b border-line/60">
      <button type="button" role="tab" aria-selected={tab === "companeros"} onClick={() => setTab("companeros")} className={`-mb-px inline-flex items-center gap-2 border-b-2 px-1 pb-3 text-sm font-semibold ${tab === "companeros" ? "border-brand-500 text-brand-700" : "border-transparent text-muted"}`}><Users size={16}/>Compañeros</button>
      <button type="button" role="tab" aria-selected={tab === "habitaciones"} onClick={() => setTab("habitaciones")} className={`-mb-px inline-flex items-center gap-2 border-b-2 px-1 pb-3 text-sm font-semibold ${tab === "habitaciones" ? "border-brand-500 text-brand-700" : "border-transparent text-muted"}`}><BedDouble size={16}/>Habitaciones</button>
    </div>
    {tab === "habitaciones" ? <div className="grid place-items-center py-16 text-center"><BedDouble size={28} className="text-brand-700"/><h2 className="mt-4 font-display text-xl font-semibold">Habitaciones disponibles</h2><p className="mt-1 text-sm text-muted">Explora los anuncios reales en Alojamientos.</p><Link to="/alojamientos" className="mt-4 text-sm font-semibold text-brand-700 hover:underline">Ver alojamientos</Link></div> : <>
      <form role="search" onSubmit={(event) => event.preventDefault()} className="mt-5 flex items-center gap-2 rounded-2xl border border-line bg-white p-1.5 shadow-sm"><Search size={18} className="ml-3 text-muted"/><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Busca por nombre, zona u ocupación" className="h-12 min-w-0 flex-1 bg-transparent outline-none"/><Button type="submit">Buscar</Button></form>
      {ownProfile?.city?.name && <button type="button" onClick={() => setSameCity((current) => !current)} className={`mt-4 rounded-full px-4 py-2 text-sm font-semibold ${sameCity ? "bg-brand-500 text-white" : "bg-brand-100 text-brand-700"}`}>Solo en {ownProfile.city.name}</button>}
      <div className="mt-8"><h2 className="font-display text-xl font-semibold sm:text-2xl">Personas disponibles</h2><p className="mt-1 text-sm text-muted">{loading ? "Cargando perfiles…" : `${visible.length} perfiles encontrados`}</p></div>
      {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {loading ? <div className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{[1, 2, 3].map((item) => <div key={item} className="h-80 animate-pulse rounded-3xl bg-brand-100"/>)}</div> : visible.length ? <><div className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{visible.map((profile) => <div key={profile.id} className={sending === profile.id ? "pointer-events-none opacity-70" : ""}><ProfileCard perfil={profile} favorito={interestIds.has(profile.id)} onToggleFavorito={() => sendInterest(profile.id)} actionLabel="Mostrar interés"/></div>)}</div>{nextCursor && <div className="mt-6 text-center"><Button variant="secondary" onClick={loadMore} disabled={loadingMore}>{loadingMore ? "Cargando perfiles…" : "Cargar más perfiles"}</Button></div>}</> : <div className="mt-5 rounded-3xl border border-dashed border-line bg-white/70 px-6 py-14 text-center"><Heart className="mx-auto text-brand-500"/><p className="mt-3 font-semibold">No hay perfiles disponibles con esos criterios.</p><p className="mt-1 text-sm text-muted">Intenta nuevamente más tarde o cambia tu búsqueda.</p></div>}
    </>}
  </div>;
}
