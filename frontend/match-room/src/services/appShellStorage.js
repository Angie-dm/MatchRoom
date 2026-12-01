const KEY = "matchroom:app-shell";
const SNAPSHOT_KEY = "matchroom:app-shell:resources";
const VERSION = 2;
const MAX_SNAPSHOT_BYTES = 12 * 1024;

// This is a compact, non-executable complement for the academic App Shell
// requirement. Cache Storage and Workbox remain the only real loading path.
const SHELL_SNAPSHOT = Object.freeze({
  version: VERSION,
  resources: [
    { type: "html", path: "/index.html", content: '<div id="root"></div>' },
    { type: "css", path: "/src/styles/index.css", content: "body{background:#faf9ff;color:#1a1a2e;font-family:Inter Variable,system-ui,sans-serif}" },
    { type: "javascript", path: "/src/main.jsx", content: 'window.matchMedia("(display-mode: standalone)")' },
    { type: "inventory", path: "/", content: "index.html, React bundle, CSS bundle, Workbox, fuentes locales, iconos PWA y logo" },
  ],
});

function read() {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) || "{}");
    return value && typeof value === "object" ? value : {};
  } catch { return {}; }
}

export function updateAppShellMetadata(patch) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ version: VERSION, ...read(), ...patch }));
  } catch { /* La interfaz no depende de Local Storage. */ }
}

export function markAppShellVisited() {
  updateAppShellMetadata({ lastVisitedAt: Date.now(), displayMode: window.matchMedia?.("(display-mode: standalone)").matches ? "standalone" : "browser" });
}

export function storeAppShellResourceSnapshot() {
  try {
    const snapshot = { ...SHELL_SNAPSHOT, updatedAt: Date.now() };
    const serialized = JSON.stringify(snapshot);
    if (serialized.length > MAX_SNAPSHOT_BYTES) return;
    localStorage.setItem(SNAPSHOT_KEY, serialized);
    updateAppShellMetadata({ resourceSnapshotVersion: VERSION, resourceSnapshotUpdatedAt: snapshot.updatedAt });
  } catch { /* QuotaExceededError must not prevent the real App Shell from loading. */ }
}
