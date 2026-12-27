"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { localDateKey } from "@/lib/task-time";

const CHECK_MS = 15_000;
/** A device clock slightly ahead would ask too soon and get yesterday again. */
const MARGIN_MS = 20_000;

/** The app may stay open overnight, above all on a phone, so it brings the new day by itself. */
export function NewDay() {
  const router = useRouter();
  useEffect(() => {
    const today = () => localDateKey(new Date(Date.now() - MARGIN_MS), Intl.DateTimeFormat().resolvedOptions().timeZone);
    let shown = today();
    const check = () => {
      // Without a connection the refresh would replace the page, so it waits for it.
      if (document.hidden || !navigator.onLine || today() === shown) return;
      shown = today();
      router.refresh();
    };
    const timer = setInterval(check, CHECK_MS);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("online", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", check);
    };
  }, [router]);
  return null;
}
