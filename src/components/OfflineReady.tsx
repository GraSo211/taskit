"use client";

import { useEffect } from "react";

/** Keeps the "no connection" page on the device. It is the same worker that shows the notifications. */
export function OfflineReady() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => { /* Without it the browser shows its own page. */ });
  }, []);
  return null;
}
