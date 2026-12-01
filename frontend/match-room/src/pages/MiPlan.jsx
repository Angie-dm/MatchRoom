import { CheckCircle2, Sparkles } from "lucide-react";
import { useCurrentUser } from "../hooks/useCurrentUser";

export default function MiPlan() {
  const user = useCurrentUser();
  const landlord = user.activeMode === "landlord";
  const features = landlord ? ["Administración de tus anuncios", "Mensajes y notificaciones dentro de la app", "Publicación sujeta a los requisitos de verificación"] : ["Explorar perfiles y alojamientos", "Matches y mensajes autorizados", "Preferencias de convivencia y ubicación"];
  return <div className="mx-auto max-w-3xl animate-fade-up"><p className="text-xs font-semibold tracking-wide text-brand-500 uppercase">Mi plan</p><h1 className="mt-2 font-display text-3xl font-semibold">Tu plan, sin letras pequeñas.</h1><section className="mt-6 rounded-3xl border border-brand-100 bg-white p-6 shadow-sm sm:p-8"><div className="flex items-start justify-between gap-4"><div><div className="inline-flex rounded-2xl bg-brand-100 p-3 text-brand-700"><Sparkles size={24}/></div><h2 className="mt-4 font-display text-2xl font-semibold">Match Room Free</h2><p className="mt-1 text-sm text-muted">Plan activo · sin tarjeta bancaria.</p></div><p className="font-display text-2xl font-semibold text-brand-700">$0 <span className="text-sm text-muted">MXN/mes</span></p></div><p className="mt-6 text-sm leading-6 text-muted">Match Room es gratuito. No existen cargos recurrentes ni se inventan límites de mensajes, matches o anuncios.</p><ul className="mt-6 space-y-3">{features.map((feature) => <li key={feature} className="flex gap-3 text-sm"><CheckCircle2 size={18} className="shrink-0 text-brand-500"/>{feature}</li>)}</ul></section></div>;
}
