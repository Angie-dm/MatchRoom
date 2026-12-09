import { Ban, Edit3, LogOut, Mail, ShieldCheck, UserRound, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { createPortal } from "react-dom";
import Avatar from "../components/Avatar";
import VerificationBadges from "../components/VerificationBadges";
import DiditIdentityVerification from "../components/DiditIdentityVerification";
import Button from "../components/ui/Button";
import Input from "../components/ui/Input";
import LocationSelector from "../components/LocationSelector";
import Textarea from "../components/ui/Textarea";
import { useAuth } from "../hooks/useAuth";
import { profileService } from "../services/profileService";
import { authService } from "../services/authService";
import { notificationsService } from "../services/notificationsService";
import { pushService } from "../services/pushService";
import { privacyService } from "../services/privacyService";
import { identityAnalysisService } from "../services/identityAnalysisService";
import { mediaService, validateImageFile } from "../services/mediaService";
import { safetyService } from "../services/safetyService";
import {
  readPrivateSnapshot,
  savePrivateSnapshot,
} from "../services/offlineAccessService";
import {
  hasProfileValue,
  profileLivingFields,
} from "../utils/profilePresentation";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { startOnboardingDraft } from "../utils/onboardingStorage";
import {
  draftFromProfile,
  nextOnboardingStep,
} from "../utils/onboardingProgress";

export default function MiPerfil() {
  const navigate = useNavigate();
  const { isDemo, restartDemo, user, logout, applySessionUser } = useAuth();
  const online = useOnlineStatus();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [profile, setProfile] = useState(null);
  const [profileError, setProfileError] = useState("");
  const [profilePhotoUrl, setProfilePhotoUrl] = useState("");
  const [profilePhotoPreview, setProfilePhotoPreview] = useState("");
  const [profilePhotoUploading, setProfilePhotoUploading] = useState(false);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    birthDate: "",
    occupation: "",
    bio: "",
  });
  const [savedForm, setSavedForm] = useState(form);
  const [livingEditing, setLivingEditing] = useState(false);
  const [living, setLiving] = useState({});
  const [cities, setCities] = useState([]);
  const [completeness, setCompleteness] = useState(null);
  const [privacy, setPrivacy] = useState(null);
  const [notificationPreferences, setNotificationPreferences] = useState(null);
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [settingSaving, setSettingSaving] = useState("");
  const [blockedUsers, setBlockedUsers] = useState([]);
  const [blocksLoading, setBlocksLoading] = useState(false);
  const [phoneEditing, setPhoneEditing] = useState(false);
  const [phone, setPhone] = useState("");
  const [identityFiles, setIdentityFiles] = useState({
    front: null,
    back: null,
  });
  const [identityPreviews, setIdentityPreviews] = useState({
    front: "",
    back: "",
  });
  const identityPreviewsRef = useRef({ front: "", back: "" });
  const [identityAnalyzing, setIdentityAnalyzing] = useState(false);
  const [identityResult, setIdentityResult] = useState(null);
  const [updatingDocument, setUpdatingDocument] = useState(false);
  const [emailResending, setEmailResending] = useState(false);
  const [emailMessage, setEmailMessage] = useState("");
  const [emailRetryAt, setEmailRetryAt] = useState(null);
  const [emailRetrySeconds, setEmailRetrySeconds] = useState(0);
  const emailResendInFlight = useRef(false);

  useEffect(() => {
    let active = true;
    if (isDemo)
      return () => {
        active = false;
      };
    if (!online && user?.id) {
      readPrivateSnapshot(user.id, "profile")
        .then((snapshot) => {
          if (!active) return;
          if (!snapshot) {
            setProfileError(
              "No hay un perfil descargado para este acceso local.",
            );
            return;
          }
          const response = snapshot.value;
          setProfile(response);
          setPhone(response.contactPhone || "");
          const next = personalFields(response);
          setForm(next);
          setSavedForm(next);
          setLiving(profileLivingFields(response));
          setProfileError(
            `Datos descargados · última actualización ${new Date(snapshot.updatedAt).toLocaleString("es-MX")}`,
          );
        })
        .catch(
          () => active && setProfileError("El espacio local está bloqueado."),
        );
      return () => {
        active = false;
      };
    }
    // Local-first: a previously confirmed encrypted profile is safe to paint
    // immediately while the server refresh is in flight.
    if (user?.id) {
      void readPrivateSnapshot(user.id, "profile")
        .then((snapshot) => {
          if (!active || !snapshot) return;
          const cached = snapshot.value;
          setProfile(cached);
          setPhone(cached.contactPhone || "");
          const next = personalFields(cached);
          setForm(next);
          setSavedForm(next);
          setLiving(profileLivingFields(cached));
        })
        .catch(() => {});
    }
    Promise.all([profileService.me(), profileService.completeness()])
      .then(async ([response, completenessResponse]) => {
        const [privacyResult, notificationsResult, blocksResult] = await Promise.allSettled([
          privacyService.me(),
          notificationsService.preferences(),
          safetyService.listBlocks(),
        ]);
        if (active) {
          const snapshot = {
            ...response,
            completenessPct:
              completenessResponse?.completenessPct ??
              response.completenessPct ??
              0,
          };
          setProfile(snapshot);
          setPhone(response.contactPhone || "");
          const next = personalFields(response);
          setForm(next);
          setSavedForm(next);
          setLiving(profileLivingFields(response));
          setCompleteness(completenessResponse);
          if (privacyResult.status === "fulfilled")
            setPrivacy(privacyResult.value);
          if (notificationsResult.status === "fulfilled")
            setNotificationPreferences(notificationsResult.value);
          if (blocksResult.status === "fulfilled")
            setBlockedUsers(blocksResult.value.data ?? []);
          void savePrivateSnapshot(user?.id, "profile", snapshot).catch(
            () => {},
          );
        }
      })
      .catch(() => {
        if (active)
          setProfileError("No pudimos cargar tu perfil. Intenta de nuevo.");
      });
    return () => {
      active = false;
    };
  }, [isDemo, online, user?.id]);

  useEffect(() => {
    if (pushService.supported())
      pushService
        .status()
        .then((value) => setPushSubscribed(value.subscribed))
        .catch(() => {});
  }, []);
  useEffect(() => {
    if (!online || !profile?.photoAssetId) return undefined;
    let active = true;
    mediaService
      .mine(profile.photoAssetId)
      .then((asset) => active && setProfilePhotoUrl(asset.viewUrl || ""))
      .catch(() => active && setProfilePhotoUrl(""));
    return () => {
      active = false;
    };
  }, [online, profile?.photoAssetId]);
  useEffect(
    () => () => {
      if (profilePhotoPreview) URL.revokeObjectURL(profilePhotoPreview);
    },
    [profilePhotoPreview],
  );

  const data = profile || {};
  const livingData = profileLivingFields(data);
  const fullName =
    [data.firstName || user?.firstName, data.lastName || user?.lastName]
      .filter(Boolean)
      .join(" ") || "Perfil sin completar";
  const completion = completeness?.completenessPct ?? data.completenessPct ?? 0;
  const ageError =
    form.birthDate && !isAdult(form.birthDate)
      ? "Debes tener al menos 18 años para usar Match Room"
      : "";
  const setField = (field) => (event) =>
    setForm({ ...form, [field]: event.target.value });
  const setLivingField = (field) => (event) =>
    setLiving({
      ...living,
      [field]:
        event.target.type === "checkbox"
          ? event.target.checked
          : event.target.value,
    });
  const saveProfile = async () => {
    if (
      !form.firstName.trim() ||
      !form.lastName.trim() ||
      !form.birthDate ||
      !form.occupation.trim() ||
      ageError
    ) {
      setError(
        ageError ||
          "Completa nombre, apellidos, fecha de nacimiento y ocupación.",
      );
      return;
    }
    setLoading(true);
    setError("");
    try {
      const payload = personalFields(form, true);
      await profileService.patchMe(payload);
      const confirmed = await profileService.me();
      const [completenessResponse] = await Promise.all([
        profileService.completeness(),
      ]);
      const next = personalFields(confirmed);
      setProfile(confirmed);
      setCompleteness(completenessResponse);
      setForm(next);
      setSavedForm(next);
      setEditing(false);
      setError("Cambios guardados correctamente.");
    } catch (requestError) {
      setError(requestError.message || "No pudimos guardar los cambios.");
    } finally {
      setLoading(false);
    }
  };
  const openLiving = async () => {
    setError("");
    setLiving(profileLivingFields(data));
    setLivingEditing(true);
    try {
      setCities(await profileService.cities());
    } catch {
      setError("No pudimos cargar los catálogos.");
    }
  };
  const saveLiving = async () => {
    const min = Number(living.budgetMin),
      max = Number(living.budgetMax);
    if (
      !Number.isFinite(min) ||
      !Number.isFinite(max) ||
      min < 0 ||
      max < min
    ) {
      setError("Revisa el presupuesto mínimo y máximo.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      if (living.cityId) {
        await profileService.patchMe({ cityId: living.cityId });
        await profileService.replacePreferredZones(living.zoneIds || []);
      }
      await profileService.putHousingPreferences({
        propertyType: living.propertyType,
        budgetMin: min,
        budgetMax: max,
        moveInDate: living.moveInDate || null,
        requiresFurnished: living.requiresFurnished,
        requiresPetsAllowed: living.requiresPetsAllowed,
      });
      await profileService.putLifestyle({
        cleanlinessLevel: living.cleanlinessLevel,
        smokes: living.smokes,
        hasPets: living.hasPets,
        noiseLevel: living.noiseLevel,
        visitsFrequency: living.visitsFrequency,
        sleepSchedule: living.sleepSchedule,
        workSchedule: living.workSchedule,
        cohabitationType: living.cohabitationType,
      });
      await profileService.putRoommatePreferences({
        smokingPolicy: living.smokingPolicy,
        petsPolicy: living.petsPolicy,
        maxNoiseLevel: living.maxNoiseLevel,
        maxVisitsFrequency: living.maxVisitsFrequency,
        minCleanlinessLevel: living.minCleanlinessLevel,
        minAge: living.minAge,
        maxAge: living.maxAge,
        exclusiveCriteria: living.exclusiveCriteria || [],
      });
      const [confirmed, completenessResponse] = await Promise.all([
        profileService.me(),
        profileService.completeness(),
      ]);
      setProfile(confirmed);
      setCompleteness(completenessResponse);
      setLiving(profileLivingFields(confirmed));
      setLivingEditing(false);
      setError("Preferencias guardadas correctamente.");
    } catch (requestError) {
      setError(requestError.message || "No pudimos guardar las preferencias.");
    } finally {
      setLoading(false);
    }
  };

  const savePrivacy = async (field, value) => {
    if (!privacy || settingSaving) return;
    const previous = privacy;
    setPrivacy({ ...privacy, [field]: value });
    setSettingSaving(field);
    setError("");
    try {
      setPrivacy(await privacyService.update({ [field]: value }));
    } catch (requestError) {
      setPrivacy(previous);
      setError(
        requestError.message ||
          "No pudimos guardar la configuración de privacidad.",
      );
    } finally {
      setSettingSaving("");
    }
  };
  const finishRoommateSearch = async () => {
    if (!privacy || settingSaving || !window.confirm("¿Ya encontraste roomie? Tu perfil dejará de aparecer en resultados de búsqueda. Tus matches y conversaciones se conservarán.")) return;
    await savePrivacy("appearInSearch", false);
  };
  const unblockUser = async (blockedUser) => {
    if (!blockedUser?.userId || !window.confirm("¿Desbloquear a esta persona? Podrá volver a encontrarte si ambos cumplen las reglas de privacidad.")) return;
    setBlocksLoading(true);
    setError("");
    try {
      await safetyService.unblock(blockedUser.userId);
      setBlockedUsers((current) => current.filter((item) => item.userId !== blockedUser.userId));
    } catch (requestError) {
      setError(requestError.message || "No pudimos desbloquear a esta persona.");
    } finally { setBlocksLoading(false); }
  };
  const saveNotificationPreference = async (field, value) => {
    if (!notificationPreferences || settingSaving) return;
    const previous = notificationPreferences;
    setNotificationPreferences({ ...notificationPreferences, [field]: value });
    setSettingSaving(field);
    setError("");
    try {
      setNotificationPreferences(
        await notificationsService.updatePreferences({ [field]: value }),
      );
    } catch (requestError) {
      setNotificationPreferences(previous);
      setError(
        requestError.message || "No pudimos guardar las notificaciones.",
      );
    } finally {
      setSettingSaving("");
    }
  };
  const togglePush = async () => {
    setSettingSaving("push");
    setError("");
    try {
      const value = pushSubscribed
        ? await pushService.disable()
        : await pushService.enable();
      setPushSubscribed(value.subscribed);
    } catch (requestError) {
      setError(
        requestError.message ||
          "No pudimos actualizar las notificaciones push.",
      );
    } finally {
      setSettingSaving("");
    }
  };
  const setAccountMode = async (mode) => {
    if (settingSaving || mode === user?.activeMode) return;
    const nextStep = nextOnboardingStep(profile, { activeMode: mode });
    if (nextStep) {
      startOnboardingDraft(
        { ...draftFromProfile(profile, user), mode },
        user?.id,
      );
      navigate("/registro/" + nextStep);
      return;
    }
    setSettingSaving("mode");
    setError("");
    try {
      // Enabling the landlord modality is separate from publication approval.
      const response =
        mode === "landlord" && !user?.landlordEnabled
          ? await authService.enableLandlord()
          : await authService.updateMode(mode);
      applySessionUser(response);
    } catch (requestError) {
      const message =
        requestError.message === "Landlord mode is not enabled for this account"
          ? "Primero habilita la modalidad Ofrezco alojamiento."
          : requestError.message || "No pudimos actualizar el modo de cuenta.";
      setError(message);
    } finally {
      setSettingSaving("");
    }
  };
  const savePhone = async () => {
    const normalized = phone.trim();
    if (normalized && !/^\+52\d{10}$/.test(normalized)) {
      setError(
        "Ingresa un número mexicano con 10 dígitos, por ejemplo +525512345678.",
      );
      return;
    }
    setLoading(true);
    setError("");
    try {
      const confirmed = await profileService.patchMe({
        contactPhone: normalized || null,
      });
      setProfile(confirmed);
      setPhone(confirmed.contactPhone || "");
      setPhoneEditing(false);
      setError(
        normalized
          ? "Número guardado. Está pendiente de verificación por SMS."
          : "Número eliminado correctamente.",
      );
    } catch (requestError) {
      setError(requestError.message || "No pudimos guardar el número.");
    } finally {
      setLoading(false);
    }
  };
  const selectProfilePhoto = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    const validationError = validateImageFile(file);
    if (validationError) {
      setError(validationError);
      return;
    }
    if (!online) {
      setError("Conéctate a internet para subir una fotografía.");
      return;
    }
    const preview = URL.createObjectURL(file);
    setProfilePhotoPreview((current) => {
      if (current) URL.revokeObjectURL(current);
      return preview;
    });
    setProfilePhotoUploading(true);
    setError("");
    try {
      const asset = await mediaService.uploadProfilePhoto(file);
      const confirmed = await profileService.patchMe({
        photoAssetId: asset.id,
      });
      setProfile(confirmed);
      setProfilePhotoUrl(asset.viewUrl || "");
      window.dispatchEvent(new Event("matchroom:profile-photo-changed"));
      setError(
        "Fotografía enviada. Se mostrará públicamente cuando la moderación la apruebe.",
      );
    } catch (requestError) {
      setError(requestError.message || "No pudimos subir la fotografía.");
    } finally {
      setProfilePhotoUploading(false);
    }
  };
  useEffect(
    () => () =>
      Object.values(identityPreviewsRef.current)
        .filter(Boolean)
        .forEach((url) => URL.revokeObjectURL(url)),
    [],
  );
  const selectIdentityImage = (side) => (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 6 * 1024 * 1024
    ) {
      setError("Selecciona una imagen JPEG, PNG o WebP de hasta 6 MB.");
      event.target.value = "";
      return;
    }
    setError("");
    setIdentityResult(null);
    const preview = URL.createObjectURL(file);
    setIdentityPreviews((current) => {
      if (current[side]) URL.revokeObjectURL(current[side]);
      const next = { ...current, [side]: preview };
      identityPreviewsRef.current = next;
      return next;
    });
    setIdentityFiles((current) => ({ ...current, [side]: file }));
  };
  const analyzeIdentity = async () => {
    if (!identityFiles.front || !identityFiles.back) {
      setError("Adjunta una imagen frontal y una posterior de la INE.");
      return;
    }
    setIdentityAnalyzing(true);
    setError("");
    setIdentityResult(null);
    try {
      const result = await identityAnalysisService.analyze(
        identityFiles.front,
        identityFiles.back,
      );
      setIdentityResult(result);
      if (result.documentValidationValid) {
        const refreshedProfile = await profileService.me();
        setProfile(refreshedProfile);
        setUpdatingDocument(false);
      }
    } catch (requestError) {
      setError(
        requestError.message ||
          "No pudimos analizar las imágenes de la identificación.",
      );
    } finally {
      setIdentityAnalyzing(false);
    }
  };
  useEffect(() => {
    if (isDemo || !online || user?.emailVerified) return undefined;
    const refreshVerification = () => {
      authService
        .me()
        .then(applySessionUser)
        .catch(() => {});
    };
    window.addEventListener("focus", refreshVerification);
    return () => window.removeEventListener("focus", refreshVerification);
  }, [applySessionUser, isDemo, online, user?.emailVerified]);
  useEffect(() => {
    if (!emailRetryAt) return undefined;
    const update = () => {
      const seconds = Math.max(
        0,
        Math.ceil((emailRetryAt - Date.now()) / 1000),
      );
      setEmailRetrySeconds(seconds);
      if (!seconds) setEmailRetryAt(null);
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [emailRetryAt]);
  const resendEmailVerification = async () => {
    if (emailResendInFlight.current || emailResending || emailRetrySeconds)
      return;
    emailResendInFlight.current = true;
    setEmailResending(true);
    setEmailMessage("");
    try {
      await authService.resendEmailVerification();
      setEmailMessage(
        "Correo de confirmación enviado. Revisa tu bandeja de entrada y correo no deseado.",
      );
    } catch (requestError) {
      const seconds = requestError.retryAfterSeconds;
      if (requestError.status === 429 && seconds) {
        setEmailRetryAt(Date.now() + seconds * 1000);
        setEmailMessage(
          `Demasiados intentos. Puedes reenviar el correo en ${formatRetryTime(seconds)}.`,
        );
      } else
        setEmailMessage(
          requestError.message ||
            "No pudimos reenviar el correo de confirmación.",
        );
    } finally {
      emailResendInFlight.current = false;
      setEmailResending(false);
    }
  };

  const handleLogout = async () => {
    setLoading(true);
    setError("");
    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (requestError) {
      setError(
        requestError.message || "No pudimos cerrar sesión. Intenta de nuevo.",
      );
      setLoading(false);
    }
  };
  const isLandlord = user?.activeMode === "landlord";
  const privacyCard = (
    <section className="rounded-3xl border border-line/70 bg-white p-6 shadow-sm">
      <div className="flex items-center gap-2">
        <ShieldCheck size={18} className="text-brand-500" aria-hidden="true" />
        <h2 className="font-display text-lg font-semibold">
          Privacidad y seguridad
        </h2>
      </div>
      <div className="mt-4 divide-y divide-line/60">
        {user?.activeMode !== "landlord" && privacy?.appearInSearch && <div className="py-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm font-semibold text-ink">¿Ya encontraste roomie?</p><p className="mt-1 text-xs leading-5 text-muted">Finaliza tu búsqueda ocultando tu perfil de los resultados. No elimina matches ni conversaciones.</p></div><Button variant="secondary" disabled={Boolean(settingSaving)} onClick={finishRoommateSearch}>Finalizar búsqueda</Button></div></div>}
        <SettingsToggle
          label="Mostrar mi perfil"
          description="Aparece en recomendaciones compatibles si cumple elegibilidad"
          checked={privacy?.appearInSearch}
          loading={!privacy}
          disabled={Boolean(settingSaving)}
          onChange={(value) => savePrivacy("appearInSearch", value)}
        />
        <SettingsToggle
          label="Mostrar ocupación"
          description="Permite incluir tu ocupación en el perfil público"
          checked={privacy?.showOccupation}
          loading={!privacy}
          disabled={Boolean(settingSaving)}
          onChange={(value) => savePrivacy("showOccupation", value)}
        />
        <SettingsToggle
          label="Mostrar preferencias de vivienda"
          description="Permite mostrar presupuesto y preferencias públicas"
          checked={privacy?.showHousingPreferences}
          loading={!privacy}
          disabled={Boolean(settingSaving)}
          onChange={(value) => savePrivacy("showHousingPreferences", value)}
        />
      </div>
      <p className="mt-4 text-xs leading-5 text-muted">
        Tu correo y teléfono permanecen privados. La ubicación tiene ciudad y
        zonas, pero no existe una preferencia independiente para ocultarla en el
        esquema actual.
      </p>
      <div className="mt-5 border-t border-line/60 pt-5"><div className="flex items-center gap-2"><Ban size={16} className="text-brand-700" /><h3 className="text-sm font-semibold">Usuarios bloqueados</h3></div>{blockedUsers.length ? <ul className="mt-3 divide-y divide-line/60">{blockedUsers.map((blockedUser) => <li key={blockedUser.userId} className="flex items-center justify-between gap-3 py-3"><span className="text-sm font-medium">{[blockedUser.firstName, blockedUser.lastName].filter(Boolean).join(" ") || "Usuario sin nombre"}</span><Button variant="secondary" disabled={blocksLoading} onClick={() => unblockUser(blockedUser)}>Desbloquear</Button></li>)}</ul> : <p className="mt-3 text-xs text-muted">No has bloqueado usuarios.</p>}</div>
    </section>
  );
  const verificationCard = (
    <section className="document-validation-card rounded-3xl border border-line/70 bg-white p-6 shadow-sm">
      <h2 className="font-display text-lg font-semibold">
        Verificación de perfil
      </h2>
      <div className="mt-4 rounded-2xl border border-line/60 p-4 text-sm">
        <p className="font-semibold">Correo electrónico</p>
        <p className="mt-1 text-xs text-muted">
          {user?.email || "No disponible"}
        </p>
        <p className="mt-2 text-xs font-semibold text-ink">
          {user?.emailVerified
            ? "✓ Correo verificado"
            : "Pendiente de confirmación"}
        </p>
        {!user?.emailVerified && (
          <Button
            variant="secondary"
            className="mt-3 w-full"
            disabled={emailResending || emailRetrySeconds > 0}
            onClick={resendEmailVerification}
          >
            {emailResending
              ? "Enviando correo..."
              : emailRetrySeconds
                ? `Reenviar disponible en ${formatRetryTime(emailRetrySeconds)}`
                : "Reenviar correo de confirmación"}
          </Button>
        )}
        {emailMessage && (
          <p
            role="status"
            className="mt-3 rounded-xl bg-brand-50 p-3 text-xs leading-5 text-brand-700"
          >
            {emailMessage}
          </p>
        )}
      </div>
      <div className="mt-5 border-t border-line/60 pt-4">
        <p className="text-sm font-semibold">Verificación de identidad</p>
        <p className="mt-1 text-xs leading-5 text-muted">
          Analiza temporalmente el frente y reverso de tu INE para comprobar
          mayoría de edad. Match Room no almacena fotografías, CURP, domicilio
          ni el texto OCR; este resultado no certifica autenticidad documental.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {[
            ["front", "Frente de la INE"],
            ["back", "Reverso de la INE"],
          ].map(([side, label]) => (
            <label
              key={side}
              className="rounded-2xl border border-dashed border-brand-300 bg-brand-50/40 p-3 text-center text-xs font-semibold text-brand-700"
            >
              <span>{label}</span>
              <input
                className="sr-only"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                onChange={selectIdentityImage(side)}
              />
              {identityPreviews[side] ? (
                <img
                  className="mt-3 h-28 w-full rounded-xl object-cover"
                  src={identityPreviews[side]}
                  alt={`Vista previa: ${label}`}
                />
              ) : (
                <span className="mt-3 block rounded-xl bg-white px-3 py-6 text-muted">
                  Seleccionar imagen
                </span>
              )}
            </label>
          ))}
        </div>
        <Button
          className="mt-4 w-full"
          disabled={
            !online ||
            identityAnalyzing ||
            !identityFiles.front ||
            !identityFiles.back
          }
          onClick={analyzeIdentity}
        >
          {identityAnalyzing
            ? "Analizando identificación..."
            : "Comprobar mayoría de edad"}
        </Button>
        {identityAnalyzing && (
          <p
            role="status"
            className="mt-3 rounded-xl bg-brand-50 p-3 text-xs leading-5 text-brand-700"
          >
            Analizando identificación...
          </p>
        )}
        {identityResult && (
          <div
            role="status"
            className="mt-3 rounded-xl bg-brand-50 p-3 text-xs leading-5"
          >
            <p
              className={
                identityResult.ageCheckPassed
                  ? "font-semibold text-emerald-700"
                  : "font-semibold text-red-700"
              }
            >
              {identityResult.ageCheckPassed
                ? "✓ Mayoría de edad comprobada"
                : "No fue posible aprobar la comprobación"}
            </p>
            <ul className="mt-2 space-y-1">
              {[
                [identityResult.nameMatches, "Nombre y apellidos coincidentes"],
                [
                  identityResult.birthDateMatchesProfile,
                  "Fecha de nacimiento coincidente con el perfil",
                ],
                [
                  identityResult.adult,
                  "Mayoría de edad comprobada mediante OCR",
                ],
                [
                  identityResult.documentValid,
                  "Documento vigente según la fecha impresa",
                ],
                [
                  identityResult.dataConsistent,
                  "Datos coincidentes entre ambas imágenes",
                ],
              ].map(([state, label]) => (
                <li key={label} className={identityCheckClass(state)}>
                  {identityCheckIcon(state)} {label}
                  {state === null ? " · No se pudo extraer" : ""}
                </li>
              ))}
            </ul>
            <p
              className={`mt-2 ${identityCheckClass(identityResult.ageCheckPassed ? true : identityResult.dataConsistent === null || identityResult.nameMatches === null || identityResult.documentValid === null ? null : false)}`}
            >
              {identityResult.message}
            </p>
          </div>
        )}
        {error && (
          <p
            role="alert"
            className="mt-3 rounded-xl bg-red-50 p-3 text-xs leading-5 text-red-700"
          >
            {error}
          </p>
        )}
      </div>
    </section>
  );
  const verificationStatuses = (
    <section className="rounded-3xl border border-line/70 bg-white p-6 shadow-sm">
      <h2 className="font-display text-lg font-semibold">
        Estados de verificación
      </h2>
      <VerificationBadges
        emailVerified={user?.emailVerified}
        identityVerified={user?.identityVerified}
      />
      {!user?.emailVerified && (
        <p className="mt-3 text-xs leading-5 text-muted">
          Confirma tu correo para enviar intereses, crear matches y conversar.
        </p>
      )}
      {!user?.identityVerified && (
        <p className="mt-2 text-xs leading-5 text-muted">
          La identidad es un proceso independiente y se solicita únicamente al
          publicar propiedades.
        </p>
      )}
      {!user?.identityVerified && (
        <DiditIdentityVerification
          onStatusChange={(status) => {
            if (status.verified)
              applySessionUser({ ...user, identityVerified: true });
          }}
        />
      )}
    </section>
  );
  return (
    <div
      className={`mx-auto w-full max-w-6xl animate-fade-up ${user?.activeMode === "landlord" ? "landlord-profile" : ""} ${profile?.documentValidationValid && !updatingDocument ? "document-validation-current" : ""}`}
    >
      <p className="text-xs font-semibold tracking-wide text-brand-500 uppercase">
        Mi perfil
      </p>
      <h1 className="mt-2 font-display text-3xl font-semibold">
        Un perfil tan auténtico como tú.
      </h1>
      <p className="mt-2 text-[15px] text-muted">
        Tu información, tus preferencias y tu tranquilidad.
      </p>
      <VerificationBadges
        emailVerified={user?.emailVerified}
        identityVerified={user?.identityVerified}
      />
      {profile?.documentValidationValid && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <p className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
            <ShieldCheck size={16} aria-hidden="true" />
            Mayoría de edad validada mediante INE
          </p>
          {!updatingDocument && (
            <button
              type="button"
              className="text-xs font-semibold text-brand-700 hover:underline"
              onClick={() => setUpdatingDocument(true)}
            >
              Actualizar documento
            </button>
          )}
        </div>
      )}

      {!profile && !profileError && (
        <div
          className="mt-6 h-32 animate-pulse rounded-3xl bg-brand-100"
          aria-busy="true"
        />
      )}
      {profileError && (
        <p
          role="alert"
          className="mt-4 rounded-xl bg-brand-50 p-4 text-sm text-brand-700"
        >
          {profileError}
        </p>
      )}

      <section className="mt-6 rounded-3xl border border-line/70 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-center gap-4">
          <div className="relative">
            <Avatar
              name={fullName}
              src={profilePhotoPreview || profilePhotoUrl}
              size="size-16"
              className="text-lg"
            />
            <label className="absolute -right-1 -bottom-1 cursor-pointer rounded-full bg-brand-600 px-2 py-1 text-[10px] font-semibold text-white shadow-sm">
              {profilePhotoUploading ? "Subiendo…" : "Foto"}
              <input
                className="sr-only"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={profilePhotoUploading || !online}
                onChange={selectProfilePhoto}
              />
            </label>
          </div>
          <div className="min-w-0">
            <p className="font-display text-xl font-semibold">{fullName}</p>
            <p className="truncate text-sm text-muted">
              {data.occupation || "Ocupación sin especificar"}
            </p>
          </div>
          <div className="ml-auto w-32">
            <p className="text-xs font-semibold text-brand-700">
              Perfil al {completion}%
            </p>
            <div className="mt-2 h-2 rounded-full bg-brand-100">
              <div
                className="h-2 rounded-full bg-brand-500"
                style={{ width: `${completion}%` }}
              />
            </div>
          </div>
        </div>
      </section>
      <div className="profile-layout mt-5">
        <div className="profile-column profile-column-left">
          <section className="rounded-3xl border border-line/70 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold">
                Tus datos personales
              </h2>
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="text-brand-500"
              >
                <Edit3 size={18} />
              </button>
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <Field label="Nombre" value={data.firstName} />
              <Field label="Apellidos" value={data.lastName} />
              <Field
                label="Fecha de nacimiento"
                value={formatBirthDate(data.birthDate)}
              />
              <Field label="Ocupación" value={data.occupation} />
              <Input
                label="Correo electrónico"
                value={user?.email || ""}
                disabled
                icon={Mail}
                className="sm:col-span-2"
              />
            </div>
            <Field label="Biografía" value={data.bio} className="mt-4" />
            <dl className="mt-7 divide-y divide-line/60 border-y border-line/60">
              <div className="hidden flex gap-3 py-4">
                <Mail
                  size={18}
                  className="mt-0.5 shrink-0 text-brand-500"
                  aria-hidden="true"
                />
                <div>
                  <dt className="text-xs font-semibold text-muted">
                    Correo electrónico
                  </dt>
                  <dd className="mt-1 text-sm font-medium">{user?.email}</dd>
                </div>
              </div>
              <div className="flex gap-3 py-4">
                <UserRound
                  size={18}
                  className="mt-0.5 shrink-0 text-brand-500"
                  aria-hidden="true"
                />
                <div>
                  <dt className="text-xs font-semibold text-muted">
                    Modo de cuenta
                  </dt>
                  <dd className="mt-1 text-sm font-medium">
                    {user?.activeMode === "landlord"
                      ? "Anfitrión"
                      : "Busco alojamiento"}
                  </dd>
                </div>
              </div>
            </dl>
          </section>
          {isLandlord && (
            <>
              {verificationStatuses}
              {verificationCard}
            </>
          )}
          {!isLandlord && (
            <section className="rounded-3xl border border-line/70 bg-white p-6 shadow-sm">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="font-display text-xl font-semibold">
                    Tu forma de vivir
                  </h2>
                  <p className="mt-1 text-sm text-muted">
                    Tus preferencias para encontrar el hogar ideal.
                  </p>
                </div>
                <button
                  onClick={openLiving}
                  className="text-sm font-semibold text-brand-500"
                >
                  Editar
                </button>
              </div>
              <div className="mt-6 border-b border-line/60 pb-5">
                <p className="text-xs font-semibold text-muted">
                  TU PRÓXIMO HOGAR
                </p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div>
                    <p className="text-xs text-muted">Presupuesto mensual</p>
                    <p className="mt-1 font-display text-xl font-semibold">
                      {hasProfileValue(livingData.budgetMin) &&
                      hasProfileValue(livingData.budgetMax)
                        ? `$${Number(livingData.budgetMin).toLocaleString("es-MX")} – $${Number(livingData.budgetMax).toLocaleString("es-MX")} MXN`
                        : "Sin especificar"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted">Fecha de mudanza</p>
                    <p className="mt-1 text-sm font-semibold">
                      {livingData.moveInDate || "Sin especificar"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted">Ciudad</p>
                    <p className="mt-1 text-sm font-semibold">
                      {data.city?.name || "Sin especificar"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted">Zonas preferidas</p>
                    <p className="mt-1 text-sm font-semibold">
                      {data.preferredZones?.length
                        ? data.preferredZones
                            .map((zone) => zone.name)
                            .join(", ")
                        : "Sin especificar"}
                    </p>
                  </div>
                </div>
              </div>
              <div className="mt-5">
                <p className="text-xs font-semibold text-muted">
                  TU ESTILO DE CONVIVENCIA
                </p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {[
                    ["Horario de trabajo", livingData.workSchedule],
                    ["Horario de descanso", livingData.sleepSchedule],
                    ["Nivel de limpieza", livingData.cleanlinessLevel],
                    ["Mascotas", livingData.hasPets],
                    ["Fumar", livingData.smokes],
                    ["Visitas", livingData.visitsFrequency],
                    ["Tipo de convivencia", livingData.cohabitationType],
                  ].map(([label, value]) => (
                    <div
                      key={label}
                      className="rounded-2xl border border-brand-100 bg-brand-50/60 p-3"
                    >
                      <p className="text-xs text-muted">{label}</p>
                      <p className="mt-1 text-sm font-semibold text-ink">
                        {livingLabel(value)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
              <div className="mt-5 border-t border-line/60 pt-5">
                <p className="text-xs font-semibold text-muted">
                  PREFERENCIAS DEL HOGAR
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <span className="rounded-full border border-brand-500/30 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700">
                    Fumar: {livingLabel(livingData.smokingPolicy)}
                  </span>
                  <span className="rounded-full border border-brand-500/30 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700">
                    Mascotas: {livingLabel(livingData.petsPolicy)}
                  </span>
                </div>
              </div>
            </section>
          )}
          {!isLandlord && privacyCard}
        </div>
        <aside className="profile-sidebar profile-column profile-column-right">
          <section className="rounded-3xl border border-line/70 bg-white p-6 shadow-sm">
            <h2 className="font-display text-xl font-semibold">Tu cuenta</h2>
            <div className="mt-6 rounded-2xl bg-brand-50 p-4 text-sm text-muted">
              <ShieldCheck
                size={17}
                className="mr-2 inline text-brand-700"
                aria-hidden="true"
              />
              Tu contraseña y tus datos de sesión nunca se muestran aquí.
            </div>

            <div className="mt-5">
              <p className="text-xs font-semibold text-muted">
                MODALIDAD ACTIVA
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={settingSaving === "mode"}
                  onClick={() => setAccountMode("seeker")}
                  className={`rounded-xl border px-3 py-2 text-xs font-semibold ${user?.activeMode === "seeker" ? "border-brand-500 bg-brand-50 text-brand-700" : "border-line text-muted"}`}
                >
                  Busco alojamiento
                </button>
                <button
                  type="button"
                  disabled={settingSaving === "mode"}
                  onClick={() => setAccountMode("landlord")}
                  className={`rounded-xl border px-3 py-2 text-xs font-semibold ${user?.activeMode === "landlord" ? "border-brand-500 bg-brand-50 text-brand-700" : "border-line text-muted"}`}
                >
                  {user?.landlordEnabled
                    ? "Ofrezco alojamiento"
                    : "Habilitar para ofrecer"}
                </button>
              </div>
              <p className="mt-2 text-xs leading-5 text-muted">
                {user?.landlordEnabled
                  ? "Ambas modalidades están habilitadas; puedes alternar sin perder tus datos."
                  : "Puedes habilitar Ofrezco alojamiento. Publicar conserva la verificación de identidad requerida por el servidor."}
              </p>
            </div>
            <Link
              to="/mi-plan"
              className="mr-card-interactive mt-5 block rounded-2xl border border-brand-100 bg-brand-50/60 p-4"
            >
              <p className="text-xs font-semibold text-brand-700">
                PLAN ACTUAL
              </p>
              <div className="mt-1 flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold">Match Room Free</p>
                  <p className="text-xs text-muted">$0 MXN al mes · Activo</p>
                </div>
                <span className="text-sm font-semibold text-brand-700">
                  Ver mi plan
                </span>
              </div>
            </Link>

            {error && (
              <p role="alert" className="mt-4 text-sm text-red-600">
                {error}
              </p>
            )}
            <Button
              variant="secondary"
              icon={LogOut}
              className="mt-6"
              onClick={handleLogout}
              disabled={loading}
            >
              {loading ? "Cerrando sesión…" : "Cerrar sesión"}
            </Button>
            <div className="mt-5 flex flex-wrap gap-x-4 gap-y-2 text-xs font-semibold text-brand-700">
              <Link to="/aviso-de-privacidad" className="hover:underline">
                Aviso de Privacidad
              </Link>
              <Link to="/terminos-y-condiciones" className="hover:underline">
                Términos y Condiciones
              </Link>
            </div>
            {isDemo && (
              <Button
                variant="secondary"
                className="mt-3"
                onClick={() => {
                  restartDemo();
                  navigate("/explorar");
                }}
              >
                Reiniciar datos de demostración
              </Button>
            )}
          </section>

          {isLandlord && privacyCard}
          {!isLandlord && (
            <>
              {verificationStatuses}
              {verificationCard}
            </>
          )}
          <section className="rounded-3xl border border-line/70 bg-white p-6 shadow-sm">
            <h2 className="font-display text-lg font-semibold">
              Notificaciones
            </h2>
            <div className="mt-4 divide-y divide-line/60">
              <SettingsToggle
                label="Intereses y nuevos matches"
                description="Avisos dentro de la aplicación"
                checked={notificationPreferences?.newMatch}
                loading={!notificationPreferences}
                disabled={Boolean(settingSaving)}
                onChange={(value) =>
                  saveNotificationPreference("newMatch", value)
                }
              />
              <SettingsToggle
                label="Nuevos mensajes"
                description="Avisos dentro de la aplicación"
                checked={notificationPreferences?.newMessage}
                loading={!notificationPreferences}
                disabled={Boolean(settingSaving)}
                onChange={(value) =>
                  saveNotificationPreference("newMessage", value)
                }
              />
              <SettingsToggle
                label="Notificaciones push"
                description={
                  pushService.supported()
                    ? "Recibe avisos cuando la aplicación no está abierta"
                    : "Este navegador no es compatible"
                }
                checked={pushSubscribed}
                loading={false}
                disabled={!pushService.supported() || Boolean(settingSaving)}
                onChange={togglePush}
              />
            </div>
            <p className="mt-4 text-xs leading-5 text-muted">
              Los resúmenes por correo no están disponibles: no hay SMTP
              configurado.
            </p>
          </section>
        </aside>
      </div>
      {editing &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] grid place-items-center bg-black/45 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-profile-title"
            onKeyDown={(e) => {
              if (e.key === "Escape" && !loading) {
                setForm(savedForm);
                setEditing(false);
              }
            }}
            tabIndex="-1"
          >
            <div className="max-h-[90dvh] w-full max-w-[520px] overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl sm:p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2
                    id="edit-profile-title"
                    className="font-display text-2xl font-semibold"
                  >
                    Editar datos personales
                  </h2>
                  <p className="mt-1 text-sm text-muted">
                    Actualiza tu información.
                  </p>
                </div>
                <button
                  aria-label="Cerrar"
                  disabled={loading}
                  onClick={() => {
                    setForm(savedForm);
                    setEditing(false);
                  }}
                  className="rounded-xl p-2 text-muted hover:bg-brand-50"
                >
                  <X size={20} />
                </button>
              </div>
              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <Input
                  label="Nombre"
                  value={form.firstName}
                  onChange={setField("firstName")}
                />
                <Input
                  label="Apellidos"
                  value={form.lastName}
                  onChange={setField("lastName")}
                />
                <Input
                  label="Fecha de nacimiento"
                  type="date"
                  max={adultDate()}
                  value={form.birthDate}
                  onChange={setField("birthDate")}
                  error={ageError}
                />
                <Input
                  label="Ocupación"
                  value={form.occupation}
                  onChange={setField("occupation")}
                />
                <Input
                  label="Correo electrónico"
                  value={user?.email || ""}
                  disabled
                  icon={Mail}
                  className="sm:col-span-2"
                />
              </div>
              <Textarea
                className="mt-4"
                label="Biografía"
                value={form.bio}
                onChange={setField("bio")}
              />
              {error && (
                <p role="alert" className="mt-3 text-sm text-red-600">
                  {error}
                </p>
              )}
              <div className="mt-6 flex justify-end gap-3">
                <Button
                  variant="secondary"
                  disabled={loading}
                  onClick={() => {
                    setForm(savedForm);
                    setEditing(false);
                  }}
                >
                  Cancelar
                </Button>
                <Button disabled={loading} onClick={saveProfile}>
                  {loading ? "Guardando…" : "Guardar cambios"}
                </Button>
              </div>
            </div>
          </div>,
          document.body,
        )}
      {livingEditing &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] grid place-items-center bg-black/45 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-living-title"
          >
            <div className="max-h-[90dvh] w-full max-w-[640px] overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl sm:p-6">
              <div className="flex justify-between gap-4">
                <div>
                  <h2
                    id="edit-living-title"
                    className="font-display text-2xl font-semibold"
                  >
                    Editar mi forma de vivir
                  </h2>
                  <p className="mt-1 text-sm text-muted">
                    Actualiza tus preferencias de vivienda y convivencia.
                  </p>
                </div>
                <button
                  aria-label="Cerrar"
                  disabled={loading}
                  onClick={() => setLivingEditing(false)}
                  className="rounded-xl p-2 text-muted hover:bg-brand-50"
                >
                  <X />
                </button>
              </div>
              <h3 className="mt-5 text-sm font-semibold">
                Ubicación y presupuesto
              </h3>
              <div className="mt-3">
                <LocationSelector
                  cities={cities}
                  cityId={living.cityId}
                  zoneIds={living.zoneIds || []}
                  onCityChange={(cityId) =>
                    setLiving((current) => ({
                      ...current,
                      cityId,
                      zoneIds: [],
                    }))
                  }
                  onZoneIdsChange={(zoneIds) =>
                    setLiving((current) => ({ ...current, zoneIds }))
                  }
                  disabled={loading}
                />
              </div>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <Input
                  label="Presupuesto mínimo"
                  type="number"
                  value={living.budgetMin ?? ""}
                  onChange={setLivingField("budgetMin")}
                />
                <Input
                  label="Presupuesto máximo"
                  type="number"
                  value={living.budgetMax ?? ""}
                  onChange={setLivingField("budgetMax")}
                />
                <Input
                  label="Fecha de mudanza"
                  type="date"
                  value={living.moveInDate ?? ""}
                  onChange={setLivingField("moveInDate")}
                  className="sm:col-span-2"
                />
              </div>
              <h3 className="mt-5 text-sm font-semibold">
                Hábitos de convivencia
              </h3>
              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                {Object.entries(LIVING_LABELS).map(([key, label]) => (
                  <Select
                    key={key}
                    label={label}
                    value={living[key]}
                    onChange={setLivingField(key)}
                    options={LIVING_OPTIONS[key]}
                  />
                ))}
              </div>
              {error && (
                <p role="alert" className="mt-3 text-sm text-red-600">
                  {error}
                </p>
              )}
              <div className="mt-6 flex justify-end gap-3">
                <Button
                  variant="secondary"
                  disabled={loading}
                  onClick={() => setLivingEditing(false)}
                >
                  Cancelar
                </Button>
                <Button disabled={loading} onClick={saveLiving}>
                  {loading ? "Guardando…" : "Guardar preferencias"}
                </Button>
              </div>
            </div>
          </div>,
          document.body,
        )}
      {phoneEditing &&
        createPortal(
          <div
            className="fixed inset-0 z-[110] grid place-items-center bg-black/45 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="phone-title"
          >
            <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2
                    id="phone-title"
                    className="font-display text-xl font-semibold"
                  >
                    Número de teléfono
                  </h2>
                  <p className="mt-1 text-sm text-muted">
                    Se guarda de forma privada y requiere verificación por SMS.
                  </p>
                </div>
                <button
                  aria-label="Cerrar"
                  disabled={loading}
                  onClick={() => setPhoneEditing(false)}
                  className="rounded-xl p-2 text-muted hover:bg-brand-50"
                >
                  <X size={20} />
                </button>
              </div>
              <Input
                className="mt-5"
                label="Teléfono de México"
                type="tel"
                placeholder="+525512345678"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
              />
              <p className="mt-2 text-xs text-muted">
                Código inicial: +52. No se enviará ningún SMS hasta configurar
                un proveedor autorizado.
              </p>
              {error && (
                <p role="alert" className="mt-3 text-sm text-red-600">
                  {error}
                </p>
              )}
              <div className="mt-6 flex justify-end gap-3">
                <Button
                  variant="secondary"
                  disabled={loading}
                  onClick={() => setPhoneEditing(false)}
                >
                  Cancelar
                </Button>
                <Button disabled={loading} onClick={savePhone}>
                  {loading ? "Guardando…" : "Guardar número"}
                </Button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

function personalFields(source = {}, trim = false) {
  return ["firstName", "lastName", "birthDate", "occupation", "bio"].reduce(
    (result, key) => {
      const value = source[key] ?? "";
      result[key] = trim && typeof value === "string" ? value.trim() : value;
      return result;
    },
    {},
  );
}
function adultDate() {
  const d = new Date();
  return `${d.getFullYear() - 18}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function formatRetryTime(seconds) {
  const minutes = Math.floor(seconds / 60),
    remaining = seconds % 60;
  return minutes
    ? `${minutes} min ${String(remaining).padStart(2, "0")} s`
    : `${remaining} s`;
}
function isAdult(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  if (
    d.getFullYear() != m[1] ||
    d.getMonth() != +m[2] - 1 ||
    d.getDate() != m[3]
  )
    return false;
  const n = new Date();
  let a = n.getFullYear() - d.getFullYear();
  if (
    n.getMonth() < d.getMonth() ||
    (n.getMonth() == d.getMonth() && n.getDate() < d.getDate())
  )
    a--;
  return a >= 18;
}
function formatBirthDate(value) {
  if (!value) return "Sin especificar";
  const [y, m, d] = value.split("-");
  return `${d}/${m}/${y}${isAdult(value) ? ` · ${new Date().getFullYear() - Number(y)} años` : ""}`;
}
function identityCheckClass(value) {
  return value === true
    ? "text-emerald-700"
    : value === false
      ? "text-red-700"
      : "text-amber-700";
}
function identityCheckIcon(value) {
  return value === true ? "✓" : value === false ? "✕" : "!";
}
function Field({ label, value, className = "" }) {
  return (
    <div className={className}>
      <p className="text-xs font-semibold text-muted">{label}</p>
      <p className="mt-1 text-sm font-medium">{value || "Sin especificar"}</p>
    </div>
  );
}
function livingLabel(value) {
  return (
    {
      flexible: "Flexible",
      morning: "Mañana",
      afternoon: "Tarde",
      night: "Noche",
      remote: "Remoto",
      early: "Temprano",
      regular: "Regular",
      late: "Tarde",
      rare: "Poco frecuentes",
      sometimes: "A veces",
      often: "Frecuentes",
      never: "Nunca",
      join_existing_home: "Integrarme a un hogar existente",
      find_place_together: "Encontrar vivienda juntos",
      any: "Cualquiera",
      accept: "Acepto",
      reject: "No acepto",
      indifferent: "Me es indiferente",
      true: "Sí",
      false: "No",
    }[String(value)] ??
    value ??
    "Sin especificar"
  );
}
const LIVING_LABELS = {
  workSchedule: "Horario de trabajo o estudio",
  sleepSchedule: "Horario de descanso",
  cohabitationType: "Tipo de convivencia",
  visitsFrequency: "Frecuencia de visitas",
  smokingPolicy: "Política de fumar",
  petsPolicy: "Política de mascotas",
};
const LIVING_OPTIONS = {
  workSchedule: [
    ["morning", "Mañana"],
    ["afternoon", "Tarde"],
    ["night", "Noche"],
    ["remote", "Remoto"],
    ["flexible", "Flexible"],
  ],
  sleepSchedule: [
    ["early", "Temprano"],
    ["regular", "Regular"],
    ["late", "Tarde"],
  ],
  cohabitationType: [
    ["join_existing_home", "Integrarme a un hogar existente"],
    ["find_place_together", "Encontrar vivienda juntos"],
    ["any", "Cualquiera"],
  ],
  visitsFrequency: [
    ["never", "Nunca"],
    ["rare", "Poco frecuentes"],
    ["sometimes", "A veces"],
    ["often", "Frecuentes"],
  ],
  smokingPolicy: [
    ["accept", "Acepto"],
    ["reject", "No acepto"],
    ["indifferent", "Me es indiferente"],
  ],
  petsPolicy: [
    ["accept", "Acepto"],
    ["reject", "No acepto"],
    ["indifferent", "Me es indiferente"],
  ],
};
function Select({ label, value, onChange, options = [] }) {
  return (
    <label className="flex flex-col gap-1 text-sm font-semibold">
      {label}
      <select
        className="h-11 rounded-xl border border-line bg-white px-3 font-normal"
        value={value ?? ""}
        onChange={onChange}
      >
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
}
function SettingsToggle({
  label,
  description,
  checked,
  disabled,
  loading,
  onChange,
}) {
  const id = `setting-${label.toLowerCase().replaceAll(" ", "-")}`;
  return (
    <label
      htmlFor={id}
      className="flex cursor-pointer items-start gap-3 py-4 first:pt-0 last:pb-0"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-ink">{label}</span>
        <span className="mt-1 block text-xs leading-5 text-muted">
          {description}
        </span>
      </span>
      <span className="relative mt-1 inline-flex shrink-0">
        {loading ? (
          <span className="text-xs text-muted">Cargando…</span>
        ) : (
          <>
            <input
              id={id}
              type="checkbox"
              className="peer sr-only"
              checked={Boolean(checked)}
              disabled={disabled}
              onChange={(event) => onChange(event.target.checked)}
            />
            <span
              aria-hidden="true"
              className="h-6 w-11 rounded-full bg-line transition peer-checked:bg-brand-500 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-500 peer-disabled:opacity-50 after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow-sm after:transition peer-checked:after:translate-x-5"
            />
          </>
        )}
      </span>
    </label>
  );
}
