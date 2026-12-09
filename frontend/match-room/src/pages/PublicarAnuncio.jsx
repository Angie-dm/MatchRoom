import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Navigation, Save, Send } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  CircleMarker,
  MapContainer,
  Marker,
  TileLayer,
  useMapEvents,
} from "react-leaflet";
import { Link, useNavigate, useParams } from "react-router-dom";
import Button from "../components/ui/Button";
import Input from "../components/ui/Input";
import Textarea from "../components/ui/Textarea";
import { profileService } from "../services/profileService";
import { propertyService } from "../services/propertyService";
import { mediaService, validateImageFile } from "../services/mediaService";
import { useAuth } from "../hooks/useAuth";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import {
  readPrivateSnapshot,
  savePrivateSnapshot,
} from "../services/offlineAccessService";

const CENTER = [23.6345, -102.5528];
const blank = {
  propertyType: "room",
  title: "",
  rentAmount: "",
  depositAmount: "",
  additionalCostsEstimate: "",
  availableFrom: "",
  description: "",
  cityId: "",
  zoneId: "",
  bedrooms: "",
  bathrooms: "",
  minContractMonths: "",
  furnished: false,
  petsAllowed: false,
  smokersAllowed: false,
  requiresGuarantor: false,
  requiresIncomeProof: false,
  houseRules: "",
  latitude: "",
  longitude: "",
};
const pin = L.divIcon({
  className: "",
  iconAnchor: [15, 30],
  html: '<span style="display:block;width:30px;height:30px;border-radius:9999px;background:#7c3aed;border:3px solid white;box-shadow:0 2px 8px rgba(46,16,101,.35)"></span>',
});
const point = (lat, lng) =>
  Number.isFinite(Number(lat)) &&
  Number.isFinite(Number(lng)) &&
  Number(lat) >= -90 &&
  Number(lat) <= 90 &&
  Number(lng) >= -180 &&
  Number(lng) <= 180
    ? [Number(lat), Number(lng)]
    : null;
const round = (value) => Math.round(value * 1000) / 1000;
const dateInputValue = (value) =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)
    ? value.slice(0, 10)
    : "";
function Picker({ value, onChange }) {
  useMapEvents({
    click: ({ latlng }) =>
      onChange({ latitude: round(latlng.lat), longitude: round(latlng.lng) }),
  });
  return value ? (
    <>
      <Marker
        position={value}
        icon={pin}
        draggable
        eventHandlers={{
          dragend: (event) => {
            const p = event.target.getLatLng();
            onChange({ latitude: round(p.lat), longitude: round(p.lng) });
          },
        }}
      />
      <CircleMarker
        center={value}
        radius={42}
        pathOptions={{
          color: "#7c3aed",
          fillColor: "#7c3aed",
          fillOpacity: 0.08,
        }}
      />
    </>
  ) : null;
}

export default function PublicarAnuncio() {
  const { id: editId } = useParams();
  const { user } = useAuth();
  return <PropertyEditor key={`${user?.id ?? "anonymous"}:${editId ?? "new"}`} editId={editId} user={user} />;
}

function PropertyEditor({ editId, user }) {
  const navigate = useNavigate();
  const online = useOnlineStatus();
  const [data, setData] = useState(blank);
  const [cities, setCities] = useState([]);
  const [zones, setZones] = useState([]);
  const [amenities, setAmenities] = useState([]);
  const [selectedAmenities, setSelectedAmenities] = useState([]);
  const [propertyId, setPropertyId] = useState("");
  const [propertyStatus, setPropertyStatus] = useState("draft");
  const [propertyPhotos, setPropertyPhotos] = useState([]);
  const [pendingPropertyPhotos, setPendingPropertyPhotos] = useState([]);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [issues, setIssues] = useState([]);
  const location = point(data.latitude, data.longitude);
  const errors = useMemo(
    () => Object.fromEntries(issues.map((item) => [item.field, item.message])),
    [issues],
  );
  const update = (key) => (event) =>
    setData((old) => ({
      ...old,
      [key]:
        event.target.type === "checkbox"
          ? event.target.checked
          : event.target.value,
    }));
  const setLocation = ({ latitude, longitude }) =>
    setData((old) => ({
      ...old,
      latitude: String(latitude),
      longitude: String(longitude),
    }));
  useEffect(() => {
    let alive = true;
    Promise.all([profileService.cities(), profileService.amenities()])
      .then(([cityData, amenityData]) => {
        if (alive) {
          setCities(cityData);
          setAmenities(amenityData);
        }
      })
      .catch(() => alive && setError("No pudimos cargar los catálogos."));
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    if (!data.cityId) return undefined;
    let alive = true;
    profileService
      .zones(data.cityId)
      .then((items) => alive && setZones(items))
      .catch(() => alive && setError("No pudimos cargar las zonas."));
    return () => {
      alive = false;
    };
  }, [data.cityId]);
  useEffect(() => {
    if (!editId || !user?.id) return undefined;
    let alive = true;
    propertyService
      .mineDetail(editId)
      .then((item) => {
        if (!alive) return;
        setPropertyId(item.id);
        setPropertyStatus(item.status || "draft");
        void mediaService
          .propertyPhotos(item.id)
          .then((photos) => alive && setPropertyPhotos(photos))
          .catch(() => alive && setError("No pudimos cargar las fotografías del alojamiento."));
        setSelectedAmenities(
          (item.amenities ?? []).map((amenity) => amenity.id),
        );
        setData({
          propertyType: item.propertyType || "room",
          title: item.title || "",
          rentAmount: item.rentAmount || "",
          depositAmount: item.depositAmount || "",
          additionalCostsEstimate: item.additionalCostsEstimate || "",
          availableFrom: dateInputValue(item.availableFrom),
          description: item.description || "",
          cityId: item.cityId || "",
          zoneId: item.zoneId || "",
          bedrooms: item.bedrooms ?? "",
          bathrooms: item.bathrooms ?? "",
          minContractMonths: item.minContractMonths ?? "",
          furnished: item.furnished,
          petsAllowed: item.petsAllowed,
          smokersAllowed: item.smokersAllowed,
          requiresGuarantor: item.requiresGuarantor,
          requiresIncomeProof: item.requiresIncomeProof,
          houseRules: item.houseRules || "",
          latitude: item.locationPublic?.latitude ?? "",
          longitude: item.locationPublic?.longitude ?? "",
        });
      })
      .catch((requestError) => {
        if (!alive) return;
        if (requestError.status === 403 || requestError.status === 404) {
          navigate("/mis-propiedades", { replace: true });
          return;
        }
        setError(requestError.message || "No pudimos cargar este anuncio.");
      });
    return () => {
      alive = false;
    };
  }, [editId, navigate, user?.id]);
  useEffect(() => {
    if (editId || online || !user?.id) return undefined;
    let alive = true;
    readPrivateSnapshot(user.id, "property-draft:new")
      .then((snapshot) => {
        if (!alive || !snapshot) return;
        setData(snapshot.value.data || blank);
        setSelectedAmenities(snapshot.value.selectedAmenities || []);
        setSuccess(
          `Borrador local recuperado · ${new Date(snapshot.updatedAt).toLocaleString("es-MX")}`,
        );
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [editId, online, user?.id]);
  const useLocation = () => {
    if (!navigator.geolocation) {
      setError("Tu navegador no permite obtener la ubicación.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocation({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
        setLocating(false);
      },
      () => {
        setError(
          "No pudimos obtener tu ubicación. Revisa el permiso e inténtalo de nuevo.",
        );
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    );
  };
  const payload = () => {
    const money = (key) => (data[key] === "" ? null : Number(data[key]));
    const whole = (key) => (data[key] === "" ? null : Number(data[key]));
    if (!location && (data.latitude || data.longitude))
      throw new Error("Selecciona una ubicación pública válida en el mapa.");
    if (data.title.trim().length > 120)
      throw new Error("El título no puede superar 120 caracteres.");
    if (
      data.rentAmount &&
      (!Number.isFinite(money("rentAmount")) || money("rentAmount") <= 0)
    )
      throw new Error("Escribe un precio mensual válido.");
    return {
      propertyType: data.propertyType,
      title: data.title.trim() || null,
      description: data.description.trim() || null,
      cityId: data.cityId || null,
      zoneId: data.zoneId || null,
      rentAmount: money("rentAmount"),
      depositAmount: money("depositAmount"),
      additionalCostsEstimate: money("additionalCostsEstimate"),
      availableFrom: data.availableFrom || null,
      bedrooms: whole("bedrooms"),
      bathrooms: whole("bathrooms"),
      minContractMonths: whole("minContractMonths"),
      furnished: data.furnished,
      petsAllowed: data.petsAllowed,
      smokersAllowed: data.smokersAllowed,
      requiresGuarantor: data.requiresGuarantor,
      requiresIncomeProof: data.requiresIncomeProof,
      houseRules: data.houseRules.trim() || null,
      ...(location
        ? {
            locationPublic: {
              latitude: Number(data.latitude),
              longitude: Number(data.longitude),
            },
          }
        : {}),
    };
  };
  const saveLocalDraft = async () => {
    if (!user?.id)
      throw new Error("Inicia sesión para guardar un borrador local.");
    await savePrivateSnapshot(
      user.id,
      `property-draft:${propertyId || "new"}`,
      {
        data,
        selectedAmenities,
        propertyId: propertyId || null,
        propertyStatus,
        savedAt: Date.now(),
      },
    );
    setSuccess(
      "Borrador guardado solo en este dispositivo. No se ha publicado ni enviado al servidor.",
    );
  };
  const save = async (submit) => {
    setLoading(true);
    setError("");
    setSuccess("");
    setIssues([]);
    try {
      if (!navigator.onLine) {
        if (submit)
          throw new Error(
            "Conéctate a internet para enviar un anuncio a revisión.",
          );
        await saveLocalDraft();
        return;
      }
      const saved = propertyId
        ? await propertyService.update(propertyId, payload())
        : await propertyService.create(payload());
      const id = saved.id ?? propertyId;
      setPropertyId(id);
      await propertyService.replaceAmenities(id, selectedAmenities);
      await uploadPendingPropertyPhotos(id);
      if (
        !submit ||
        propertyStatus === "active" ||
        propertyStatus === "paused"
      ) {
        setSuccess(
          propertyStatus === "active"
            ? "Cambios guardados. Tu anuncio publicado conserva su estado."
            : "Cambios guardados correctamente.",
        );
        return;
      }
      const review = await propertyService.submitReview(id);
      if (!review.approved) {
        setIssues(review.errors ?? []);
        setError("Tu anuncio necesita algunas correcciones.");
        return;
      }
      setPropertyStatus("active");
      setSuccess(
        "¡Tu anuncio ha sido publicado! Tu alojamiento ya está disponible en Match Room.",
      );
    } catch (requestError) {
      setError(requestError.message || "No pudimos guardar el anuncio.");
    } finally {
      setLoading(false);
    }
  };
  const uploadPropertyPhotos = (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    if (!files.length) return;
    if (propertyPhotos.length + pendingPropertyPhotos.length + files.length > 15) {
      setError("Cada alojamiento admite un máximo de 15 fotografías.");
      return;
    }
    const invalid = files.map(validateImageFile).find(Boolean);
    if (invalid) {
      setError(invalid);
      return;
    }
    setPendingPropertyPhotos((current) => [...current, ...files.map((file, index) => ({ id: `${file.name}-${file.lastModified}-${index}`, file, previewUrl: URL.createObjectURL(file), isCover: current.length + index === 0 && propertyPhotos.length === 0 }))]);
  };
  const uploadPendingPropertyPhotos = async (id) => {
    if (!pendingPropertyPhotos.length) return;
    if (!online) throw new Error("Conéctate a internet para subir las fotografías seleccionadas.");
    setUploadingPhotos(true);
    try {
      const uploaded = [];
      for (const photo of pendingPropertyPhotos) {
        const used = new Set([...propertyPhotos, ...uploaded].map((item) => item.position));
        const position = Array.from({ length: 15 }, (_, index) => index + 1).find((value) => !used.has(value));
        if (!position) throw new Error("Cada alojamiento admite un máximo de 15 fotografías.");
        uploaded.push({ ...(await mediaService.uploadPropertyPhoto(photo.file, { propertyId: id, position, isCover: photo.isCover })), position, isCover: photo.isCover });
      }
      pendingPropertyPhotos.forEach((photo) => URL.revokeObjectURL(photo.previewUrl));
      setPropertyPhotos((current) => [...current, ...uploaded]);
      setPendingPropertyPhotos([]);
      setSuccess("Fotografías enviadas. Solo se publicarán cuando la moderación las apruebe.");
    } finally { setUploadingPhotos(false); }
  };
  const removePendingPropertyPhoto = (id) => setPendingPropertyPhotos((current) => { const photo = current.find((item) => item.id === id); if (photo) URL.revokeObjectURL(photo.previewUrl); return current.filter((item) => item.id !== id); });
  const setPendingCover = (id) => setPendingPropertyPhotos((current) => current.map((photo) => ({ ...photo, isCover: photo.id === id })));
  const removePropertyPhoto = async (assetId) => {
    setUploadingPhotos(true);
    setError("");
    try {
      await mediaService.remove(assetId);
      setPropertyPhotos((current) =>
        current.filter((photo) => photo.id !== assetId),
      );
    } catch (requestError) {
      setError(requestError.message || "No pudimos eliminar la fotografía.");
    } finally {
      setUploadingPhotos(false);
    }
  };
  const toggleAmenity = (id) =>
    setSelectedAmenities((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id],
    );
  return (
    <div className="animate-fade-up">
      <p className="text-xs font-semibold tracking-wide text-brand-500 uppercase">
        {propertyId ? "Editar anuncio" : "Publicar anuncio"}
      </p>
      <h1 className="mt-2 font-display text-3xl font-semibold">
        {propertyId
          ? "Actualiza tu alojamiento."
          : "Haz espacio para un buen match."}
      </h1>
      <p className="mt-2 text-sm text-muted">
        Guarda un borrador o envíalo a revisión cuando esté completo.
      </p>
      <div className="mt-6 space-y-5">
        <Card title="Lo esencial de tu espacio">
          <div className="flex rounded-xl bg-brand-50 p-1">
            {[
              ["room", "Habitación"],
              ["apartment", "Departamento"],
            ].map(([value, label]) => (
              <button
                type="button"
                key={value}
                onClick={() =>
                  setData((old) => ({ ...old, propertyType: value }))
                }
                className={`flex-1 rounded-lg py-2 text-sm font-semibold ${data.propertyType === value ? "bg-white text-brand-700 shadow-sm" : "text-muted"}`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <Input
              label="Título"
              value={data.title}
              maxLength="120"
              onChange={update("title")}
              error={errors.title}
              className="sm:col-span-2"
              hint={`${data.title.length}/120 caracteres`}
            />
            <Input
              label="Precio mensual (MXN)"
              type="number"
              min="0.01"
              step="0.01"
              value={data.rentAmount}
              onChange={update("rentAmount")}
              error={errors.rentAmount}
            />
            <Input
              label="Disponible desde"
              type="date"
              value={data.availableFrom}
              onChange={update("availableFrom")}
              error={errors.availableFrom}
            />
            <Select
              label="Ciudad"
              value={data.cityId}
              error={errors.cityId}
              onChange={(event) => {
                setZones([]);
                setData((old) => ({
                  ...old,
                  cityId: event.target.value,
                  zoneId: "",
                }));
              }}
            >
              <option value="">Selecciona una ciudad</option>
              {cities.map((city) => (
                <option key={city.id} value={city.id}>
                  {city.name}
                  {city.stateName ? `, ${city.stateName}` : ""}
                </option>
              ))}
            </Select>
            <Select
              label="Zona"
              value={data.zoneId}
              disabled={!data.cityId}
              error={errors.zoneId}
              onChange={update("zoneId")}
            >
              <option value="">Selecciona una zona</option>
              {zones.map((zone) => (
                <option key={zone.id} value={zone.id}>
                  {zone.name}
                </option>
              ))}
            </Select>
          </div>
          <Textarea
            className="mt-4"
            label="Descripción"
            value={data.description}
            onChange={update("description")}
          />
          {errors.description && <Error text={errors.description} />}
        </Card>
        <Card title="Características del alojamiento">
          <div className="grid gap-4 sm:grid-cols-3">
            <Input
              label="Habitaciones"
              type="number"
              min="0"
              value={data.bedrooms}
              onChange={update("bedrooms")}
            />
            <Input
              label="Baños"
              type="number"
              min="0"
              value={data.bathrooms}
              onChange={update("bathrooms")}
            />
            <Input
              label="Contrato mínimo (meses)"
              type="number"
              min="0"
              value={data.minContractMonths}
              onChange={update("minContractMonths")}
            />
            <Input
              label="Depósito (MXN)"
              type="number"
              min="0"
              step="0.01"
              value={data.depositAmount}
              onChange={update("depositAmount")}
            />
            <Input
              label="Costos adicionales (MXN)"
              type="number"
              min="0"
              step="0.01"
              value={data.additionalCostsEstimate}
              onChange={update("additionalCostsEstimate")}
            />
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {[
              ["furnished", "Amueblado"],
              ["petsAllowed", "Se aceptan mascotas"],
              ["smokersAllowed", "Se permite fumar"],
              ["requiresGuarantor", "Requiere aval"],
              ["requiresIncomeProof", "Requiere comprobante de ingresos"],
            ].map(([key, label]) => (
              <label
                key={key}
                className="flex items-center gap-3 rounded-xl border border-line px-4 py-3 text-sm font-semibold"
              >
                <input
                  type="checkbox"
                  checked={data[key]}
                  onChange={update(key)}
                  className="size-4 accent-brand-600"
                />
                {label}
              </label>
            ))}
          </div>
        </Card>
        <Card title="Amenidades y servicios">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {amenities.map((amenity) => (
              <label
                key={amenity.id}
                className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-3 text-sm transition ${selectedAmenities.includes(amenity.id) ? "border-brand-500 bg-brand-50 text-brand-800" : "border-line bg-white"}`}
              >
                <input
                  type="checkbox"
                  checked={selectedAmenities.includes(amenity.id)}
                  onChange={() => toggleAmenity(amenity.id)}
                  className="size-4 accent-brand-600"
                />
                {amenity.name}
              </label>
            ))}
          </div>
        </Card>
        <Card title="Fotografías del alojamiento">
          <p className="mt-2 text-sm text-muted">Selecciona hasta 15 imágenes JPEG, PNG o WebP de máximo 5 MB. Se subirán después de guardar el borrador y permanecerán pendientes de moderación.</p>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {pendingPropertyPhotos.map((photo, index) => <div key={photo.id} className="relative overflow-hidden rounded-2xl border border-line bg-brand-50"><img src={photo.previewUrl} alt={`Vista previa ${index + 1}`} className="h-28 w-full object-cover"/><div className="absolute inset-x-2 bottom-2 flex gap-1"><button type="button" onClick={() => setPendingCover(photo.id)} className="rounded-lg bg-white px-2 py-1 text-[10px] font-semibold text-brand-700">{photo.isCover ? "Portada" : "Usar como portada"}</button><button type="button" onClick={() => removePendingPropertyPhoto(photo.id)} className="rounded-lg bg-white px-2 py-1 text-[10px] font-semibold text-red-700">Quitar</button></div></div>)}
            {propertyPhotos.map((photo) => <div key={photo.id} className="relative overflow-hidden rounded-2xl border border-line bg-brand-50"><img src={photo.viewUrl} alt={`Fotografía ${photo.position}`} className="h-28 w-full object-cover"/><button type="button" disabled={uploadingPhotos} onClick={() => removePropertyPhoto(photo.id)} className="absolute right-2 bottom-2 rounded-lg bg-white px-2 py-1 text-[10px] font-semibold text-red-700">Eliminar</button></div>)}
          </div>
          <label className={`mt-4 inline-flex cursor-pointer rounded-xl border border-brand-300 bg-brand-50 px-4 py-2 text-sm font-semibold text-brand-700 ${uploadingPhotos || propertyPhotos.length + pendingPropertyPhotos.length >= 15 ? "pointer-events-none opacity-60" : ""}`}>{uploadingPhotos ? "Subiendo fotografías…" : `Agregar fotografías (${propertyPhotos.length + pendingPropertyPhotos.length}/15)`}<input className="sr-only" type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={uploadPropertyPhotos}/></label>
        </Card>
        <Card title="Reglas del alojamiento">
          <Textarea
            label="Reglas y condiciones"
            value={data.houseRules}
            onChange={update("houseRules")}
          />
        </Card>
        <Card title="Ubicación pública aproximada">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <p className="text-sm text-muted">
              Selecciona un punto aproximado; no necesitas mostrar tu domicilio
              exacto.
            </p>
            <Button
              variant="secondary"
              icon={Navigation}
              disabled={locating || loading}
              onClick={useLocation}
            >
              {locating ? "Ubicando…" : "Usar mi ubicación"}
            </Button>
          </div>
          <div
            className={`mt-4 overflow-hidden rounded-2xl border ${errors.locationPublic ? "border-red-400" : "border-brand-100"}`}
          >
            <MapContainer
              center={location ?? CENTER}
              zoom={location ? 14 : 5}
              className="h-72 w-full"
              scrollWheelZoom
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <Picker value={location} onChange={setLocation} />
            </MapContainer>
            <p className="border-t border-brand-100 bg-brand-50 px-4 py-2 text-xs text-brand-800">
              Haz clic o arrastra el marcador para ajustar la ubicación pública.
            </p>
          </div>
          {errors.locationPublic && <Error text={errors.locationPublic} />}
        </Card>
        {error && (
          <div
            role="alert"
            className="rounded-xl bg-red-50 p-4 text-sm text-red-700"
          >
            <p>{error}</p>
            {issues.length > 0 && (
              <ul className="mt-2 list-disc pl-5">
                {issues.map((item) => (
                  <li key={`${item.field}-${item.message}`}>{item.message}</li>
                ))}
              </ul>
            )}
          </div>
        )}
        {success && (
          <div
            role="status"
            className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800"
          >
            <p>{success}</p>
            {success.startsWith("¡") && (
              <div className="mt-3 flex gap-4">
                <Link
                  to={`/alojamientos/${propertyId}`}
                  className="font-semibold text-brand-700"
                >
                  Ver mi anuncio
                </Link>
                <Link
                  to="/mis-propiedades"
                  className="font-semibold text-brand-700"
                >
                  Ir a Mis propiedades
                </Link>
              </div>
            )}
          </div>
        )}
        <div className="flex flex-wrap gap-3">
          <Button
            variant="secondary"
            icon={Save}
            disabled={loading}
            onClick={() => save(false)}
          >
            {loading ? "Guardando…" : "Guardar borrador"}
          </Button>
          <Button icon={Send} disabled={loading} onClick={() => save(true)}>
            {loading ? "Revisando tu anuncio…" : "Enviar a revisión"}
          </Button>
        </div>
      </div>
    </div>
  );
}
function Card({ title, children }) {
  return (
    <section className="rounded-3xl border border-line bg-white p-5 shadow-sm sm:p-7">
      <h2 className="font-display text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}
function Error({ text }) {
  return <p className="mt-1.5 text-xs text-red-600">{text}</p>;
}
function Select({ label, error, children, ...props }) {
  return (
    <label className="text-sm font-semibold">
      {label}
      <select
        {...props}
        className="mt-2 h-12 w-full rounded-2xl border border-line bg-white px-4 text-sm outline-none focus:border-brand-500 disabled:bg-brand-50"
      >
        {children}
      </select>
      {error && <Error text={error} />}
    </label>
  );
}
