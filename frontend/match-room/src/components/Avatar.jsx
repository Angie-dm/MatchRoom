import { useState } from "react";
import { initials } from "../utils/initials";

export default function Avatar({ name, src = "", size = "size-10", className = "", rectangular = false }) {
  const fallback = initials(name) || "?";
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center overflow-hidden ${rectangular ? "" : "rounded-full"} bg-linear-to-br from-brand-500 to-fuchsia-400 text-sm font-semibold text-white ${size} ${className}`}
    >
      {src ? <AvatarImage key={src} src={src} fallback={fallback} /> : fallback}
    </span>
  );
}

function AvatarImage({ src, fallback }) {
  const [failed, setFailed] = useState(false);
  return failed ? fallback : <img src={src} alt="" className="size-full object-cover" onError={() => setFailed(true)} />;
}
