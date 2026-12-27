"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconCheck, IconTimer } from "@/components/icons";
import { formatClock } from "@/lib/focus-timer";
import { dismissFinished, useFinishedFocus, useFocusTimer, useSecondsLeft } from "./focus-store";
import "./focus-pill.css";

/** The running countdown, in reach from every page. */
export function FocusPill() {
  const pathname = usePathname();
  const timer = useFocusTimer();
  const seconds = useSecondsLeft();
  const finished = useFinishedFocus();
  // The focus page already shows all of this, much larger.
  const hidden = pathname === "/enfoque";
  return <div className="fp-slot">
    {!hidden && timer && seconds !== null && <Link href="/enfoque" className="fp" aria-label={`Enfoque: quedan ${Math.ceil(seconds / 60)} minutos`}>
      <IconTimer className="size-4" /><strong>{formatClock(seconds * 1000)}</strong>
      <span>{timer.endsAt === null ? "En pausa" : timer.title || "Enfoque"}</span>
    </Link>}
    <div role="status">{!hidden && !timer && finished && <button type="button" className="fp fp-done" onClick={dismissFinished} title="Cerrar">
      <IconCheck className="size-4" /><strong>{finished.minutes} min</strong><span>{finished.rest ? "de descanso" : "de enfoque"}</span>
    </button>}</div>
  </div>;
}
