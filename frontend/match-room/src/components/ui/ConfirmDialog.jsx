import { createPortal } from "react-dom";
import Button from "./Button";

export default function ConfirmDialog({ open, title, description, children, confirmLabel = "Confirmar", confirmDisabled = false, busy = false, onCancel, onConfirm }) {
  if (!open || typeof document === "undefined") return null;
  const dismiss = () => {
    if (!busy) onCancel();
  };
  return createPortal(
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/45 p-4" role="presentation" onMouseDown={dismiss}>
      <section role="dialog" aria-modal="true" aria-labelledby="confirm-dialog-title" className="w-full max-w-md rounded-3xl border border-line/70 bg-white p-5 shadow-2xl sm:p-6" onMouseDown={(event) => event.stopPropagation()}>
        <h2 id="confirm-dialog-title" className="font-display text-xl font-semibold">{title}</h2>
        {description && <p className="mt-2 text-sm leading-6 text-muted">{description}</p>}
        {children}
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="secondary" disabled={busy} onClick={onCancel}>Cancelar</Button>
          <Button disabled={confirmDisabled || busy} onClick={onConfirm}>{busy ? "Guardando…" : confirmLabel}</Button>
        </div>
      </section>
    </div>,
    document.body,
  );
}
