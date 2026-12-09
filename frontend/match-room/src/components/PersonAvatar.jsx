import { initials } from "../utils/initials";
import { useState } from "react";

export default function PersonAvatar({ perfil, size = "size-12", className = "" }) {
  const { nombre, foto, tono } = perfil;
  const fallback = initials(nombre) || "?";
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center overflow-hidden rounded-full bg-linear-to-br text-sm font-semibold text-white ${tono} ${size} ${className}`}
    >
      {foto ? <AvatarPhoto key={foto} src={foto} fallback={fallback} /> : fallback}
    </span>
  );
}

function AvatarPhoto({ src, fallback }) {
  const [failed, setFailed] = useState(false);
  return failed ? fallback : <img src={src} alt="" className="size-full object-cover" onError={() => setFailed(true)} />;
}
