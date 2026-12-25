import { parseCapture, type Captured } from "@/lib/quick-capture";
import { addDays, localDateKey } from "@/lib/task-time";

const DAY_NAMES = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

/** The device's own clock, read at the moment of typing: the page may be open since yesterday. */
export function deviceClock() {
  const now = new Date();
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const time = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  return { timezone, today: localDateKey(now, timezone), time };
}

export function readCapture(text: string): Captured {
  const { today, time } = deviceClock();
  return parseCapture(text, today, time);
}

export function longDate(dateKey: string) {
  return new Intl.DateTimeFormat("es", { weekday: "long", day: "numeric", month: "long" }).format(new Date(`${dateKey}T12:00:00`));
}

/** "martes, 29 de diciembre, 16:00" or "se repite lun, mié, vie, 07:00". */
export function describeCapture(captured: Captured): string {
  const { today } = deviceClock();
  const when = captured.kind === "ROUTINE"
    ? captured.weekdays.length === 0 || captured.weekdays.length === 7
      ? "se repite todos los días"
      : `se repite ${[1, 2, 3, 4, 5, 6, 0].filter((day) => captured.weekdays.includes(day)).map((day) => DAY_NAMES[day]).join(", ")}`
    : captured.dateKey === null ? "sin fecha"
      : captured.dateKey === today ? "hoy"
        : captured.dateKey === addDays(today, 1) ? "mañana"
          : longDate(captured.dateKey);
  return captured.reminderTime ? `${when}, ${captured.reminderTime}` : when;
}
