import { useSyncExternalStore } from "react";
import { DEFAULT_LOOK, LOOK_STORAGE_KEY, parseLook, resolveMode, type Look } from "@/lib/appearance";

const listeners = new Set<() => void>();
let cached: { raw: string | null; look: Look } = { raw: null, look: DEFAULT_LOOK };
/** Used when the browser refuses to store anything (private mode, full disk). */
let unsaved: string | null = null;

function readRaw() {
  if (unsaved !== null) return unsaved;
  try { return localStorage.getItem(LOOK_STORAGE_KEY); } catch { return null; }
}

export function getLook(): Look {
  const raw = readRaw();
  if (raw !== cached.raw) cached = { raw, look: parseLook(raw) };
  return cached.look;
}

export function paintLook() {
  const look = getLook();
  const root = document.documentElement;
  const mode = resolveMode(look.mode, new Date().getHours());
  if (root.dataset.mode === mode && root.dataset.palette === look.palette) return;
  root.dataset.repaint = "";
  root.dataset.mode = mode;
  root.dataset.palette = look.palette;
  setTimeout(() => { delete root.dataset.repaint; }, 320);
  syncBrowserBar();
}

/** Matches the browser bar with the page. */
export function syncBrowserBar() {
  const color = getComputedStyle(document.body).getPropertyValue("--base-raised").trim();
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", color);
}

export function setLook(changes: Partial<Look>) {
  const raw = JSON.stringify({ ...getLook(), ...changes });
  try { localStorage.setItem(LOOK_STORAGE_KEY, raw); unsaved = null; } catch { unsaved = raw; }
  paintLook();
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key !== LOOK_STORAGE_KEY && event.key !== null) return;
    paintLook();
    listener();
  };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(listener); window.removeEventListener("storage", onStorage); };
}

export function useLook(): Look {
  return useSyncExternalStore(subscribe, getLook, () => DEFAULT_LOOK);
}
