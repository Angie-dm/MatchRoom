import { BadgeCheck, ShieldCheck } from "lucide-react";

/** Public, non-sensitive verification indicators. */
export default function VerificationBadges({ emailVerified, identityVerified, compact = false }) {
  const size = compact ? 15 : 16;
  if (!emailVerified && !identityVerified) return null;

  return (
    <div className={`flex flex-wrap items-center gap-2 ${compact ? "" : "mt-3"}`}>
      {emailVerified && (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700" title="Correo verificado">
          <BadgeCheck size={size} aria-hidden="true" />Correo verificado
        </span>
      )}
      {identityVerified && (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700" title="Identidad verificada">
          <ShieldCheck size={size} aria-hidden="true" />Identidad verificada
        </span>
      )}
    </div>
  );
}
