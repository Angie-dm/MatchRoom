import { BedDouble, Building2, MapPin, Plus, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import SpaceCard from "../components/SpaceCard";
import Button from "../components/ui/Button";
import { propertyService } from "../services/propertyService";
import { useCurrentUser } from "../hooks/useCurrentUser";

const gradients = ["from-violet-400 to-brand-500", "from-rose-300 to-brand-500", "from-sky-400 to-violet-500"];
function card(property, index) {
  const photos = property.photos ?? [];
  const cover = photos.find((photo) => photo.isCover) ?? photos[0];
  return {
    id: property.id,
    titulo: property.title || "Espacio sin título",
    zona: property.zoneName || property.cityName || "Ubicación sin especificar",
    tipo: property.propertyType === "room" ? "habitacion" : "departamento",
    tipoLabel: property.propertyType === "room" ? "Habitación" : "Departamento",
    personas: property.bedrooms ?? 0,
    extras: [property.furnished && "Amueblado", property.petsAllowed && "Acepta mascotas"].filter(Boolean),
    precio: Number(property.rentAmount),
    disponible: property.availableFrom ? new Date(`${property.availableFrom}T00:00:00`).toLocaleDateString("es-MX") : "por confirmar",
    foto: cover?.viewUrl || "",
    tono: gradients[index % gradients.length],
  };
}

export default function Alojamientos() {
  const user = useCurrentUser();
  const canPublish = user.activeMode === "landlord";
  const [properties, setProperties] = useState([]);
  const [query, setQuery] = useState("");
  const [type, setType] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    propertyService.search({ type: type || undefined, limit: 50 }).then((response) => { if (active) setProperties(response.data ?? []); }).catch((requestError) => { if (active) setError(requestError.message || "No pudimos cargar los alojamientos."); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [type]);
  const spaces = useMemo(() => properties.map(card).filter((property) => !query.trim() || `${property.titulo} ${property.zona}`.toLowerCase().includes(query.trim().toLowerCase())), [properties, query]);
  return <div>
    <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between"><div><p className="text-xs font-semibold tracking-wide text-brand-500 uppercase">Alojamientos</p><h1 className="mt-2 font-display text-2xl leading-tight font-semibold sm:text-3xl lg:text-4xl">Un espacio para sentirte en casa.</h1><p className="mt-2 text-[15px] text-muted">Anuncios activos obtenidos directamente del catálogo de propiedades.</p></div>{canPublish && <Link to="/publicar-anuncio"><Button icon={Plus}>Publicar anuncio</Button></Link>}</header>
    <form onSubmit={(event) => event.preventDefault()} className="mt-6 flex items-center gap-2 rounded-2xl border border-line bg-white p-1.5 shadow-sm"><Search size={18} className="ml-3 text-muted"/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Busca por título o zona" className="h-12 min-w-0 flex-1 bg-transparent outline-none"/><Button>Buscar</Button></form>
    <div className="mt-4 flex flex-wrap gap-2"><button type="button" onClick={() => setType("")} className={`rounded-full px-4 py-2 text-sm font-semibold ${!type ? "bg-brand-500 text-white" : "bg-brand-100 text-brand-700"}`}>Todos</button><button type="button" onClick={() => setType("room")} className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ${type === "room" ? "bg-brand-500 text-white" : "bg-brand-100 text-brand-700"}`}><BedDouble size={15}/>Habitaciones</button><button type="button" onClick={() => setType("apartment")} className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ${type === "apartment" ? "bg-brand-500 text-white" : "bg-brand-100 text-brand-700"}`}><Building2 size={15}/>Departamentos</button></div>
    {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    <div className="mt-8"><h2 className="font-display text-xl font-semibold sm:text-2xl">Lugares disponibles</h2><p className="mt-1 text-sm text-muted">{loading ? "Cargando anuncios…" : `${spaces.length} anuncios encontrados`}</p></div>
    {loading ? <div className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{[1, 2, 3].map((item) => <div key={item} className="h-72 animate-pulse rounded-3xl bg-brand-100"/>)}</div> : spaces.length ? <div className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{spaces.map((space) => <SpaceCard key={space.id} espacio={space}/>)}</div> : <div className="mt-5 rounded-3xl border border-dashed border-line bg-white p-12 text-center"><MapPin className="mx-auto text-brand-700"/><p className="mt-3 font-semibold">No hay alojamientos disponibles con estos filtros.</p></div>}
  </div>;
}
