import { addDays, isValidDateKey, weekdayOfDateKey, type DateKey } from "./task-time";

// Reads "comprar pan mañana 18:00". Date and time only count at the start or the
// end of the text, so words inside the title are never taken away from it.

export type QuickCapture = {
  title: string;
  dateKey: DateKey;
  reminderTime: string | null;
  /** Whether the text said when; otherwise dateKey is just today. */
  dated: boolean;
};

export type Captured =
  | { kind: "TASK"; title: string; dateKey: DateKey | null; reminderTime: string | null }
  | { kind: "ROUTINE"; title: string; weekdays: number[]; reminderTime: string | null };

const WEEKDAYS = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const plain = (text: string) => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

const key = (year: number, month: number, day: number) =>
  `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

type Reader<T> = { pattern: string; read: (match: RegExpExecArray, todayKey: DateKey) => T | null };

const TIME: Reader<string> = {
  pattern: String.raw`(a las? )?(\d{1,2})(?::([0-5]\d))?(?: ?(am|pm|hs|h)| (?:de|por) la (ma[ñn]ana|tarde|noche))?`,
  read: ([, prefix, hourText, minutes, unit, part]) => {
    let hour = Number(hourText);
    const suffix = unit?.toLowerCase();
    const period = part ? plain(part) : null;
    // "correr 2h" is a duration, "18hs" is a time.
    const explicit = prefix || minutes || period || suffix === "am" || suffix === "pm" || (suffix && hour >= 13);
    if (!explicit || hour > 23) return null;
    if ((suffix === "pm" || period === "tarde" || period === "noche") && hour < 12) hour += 12;
    else if ((suffix === "am" || period === "noche" || period === "manana") && hour === 12) hour = 0;
    return `${String(hour).padStart(2, "0")}:${minutes ?? "00"}`;
  },
};

const DATES: Reader<DateKey>[] = [
  { pattern: "hoy", read: (_, today) => today },
  { pattern: "pasado ma[ñn]ana", read: (_, today) => addDays(today, 2) },
  { pattern: "ma[ñn]ana", read: (_, today) => addDays(today, 1) },
  { pattern: String.raw`en (\d{1,3}) d[ií]as?`, read: ([, days], today) => addDays(today, Number(days)) },
  { pattern: "en una semana", read: (_, today) => addDays(today, 7) },
  {
    pattern: "(?:(?:el|este|el pr[oó]ximo|pr[oó]ximo) )?(domingo|lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado)",
    read: ([, name], today) =>
      addDays(today, (WEEKDAYS.indexOf(plain(name)) - weekdayOfDateKey(today) + 7) % 7 || 7),
  },
  {
    pattern: String.raw`(?:el )?(\d{1,2}) de (${MONTHS.join("|")})(?: (?:de |del )?(\d{4}))?`,
    read: ([, day, month, year], today) => nextDate(Number(day), MONTHS.indexOf(plain(month)) + 1, year, today),
  },
  {
    pattern: String.raw`(?:el )?(\d{1,2})/(\d{1,2})(?:/(\d{4}))?`,
    read: ([, day, month, year], today) => nextDate(Number(day), Number(month), year, today),
  },
  {
    pattern: String.raw`el (?:d[ií]a )?(\d{1,2})`,
    read: ([, day], today) => {
      const [year, month] = today.split("-").map(Number);
      // Skips the months that lack that day, such as the 31st.
      for (let offset = 0; offset < 12; offset += 1) {
        const index = month - 1 + offset;
        const candidate = key(year + Math.floor(index / 12), (index % 12) + 1, Number(day));
        if (isValidDateKey(candidate) && candidate >= today) return candidate;
      }
      return null;
    },
  },
];

function nextDate(day: number, month: number, year: string | undefined, today: DateKey): DateKey | null {
  const thisYear = Number(today.slice(0, 4));
  const candidates = year ? [key(Number(year), month, day)] : [key(thisYear, month, day), key(thisYear + 1, month, day)];
  return candidates.find((candidate) => isValidDateKey(candidate) && candidate >= today) ?? null;
}

// "todos los lunes", "por la mañana" or "de 18:00 a 19:00" are part of the title.
const DANGLING = /(?:^|\s)(?:los|las|la|el|cada|de|del|por|a|esta|y|o|entre|hasta|desde)$/i;

function take<T>(text: string, reader: Reader<T>, today: DateKey): { rest: string; value: T } | null {
  const pattern = `(?:para )?${reader.pattern}`;
  const atEnd = new RegExp(`(?:^|[\\s,])${pattern}[.!]?$`, "i").exec(text);
  if (atEnd) {
    const rest = text.slice(0, atEnd.index).replace(/[\s,;:-]+$/, "");
    const value = reader.read(atEnd, today);
    if (rest && value !== null && !DANGLING.test(rest)) return { rest, value };
  }
  const atStart = new RegExp(`^${pattern}(?=[\\s,;:-])`, "i").exec(text);
  if (atStart) {
    const rest = text.slice(atStart[0].length).replace(/^[\s,;:-]+/, "");
    const value = reader.read(atStart, today);
    if (rest && value !== null) return { rest, value };
  }
  return null;
}

export function parseQuickCapture(text: string, today: DateKey, currentTime: string): QuickCapture {
  let title = text.normalize("NFC").replace(/\s+/g, " ").trim();
  let dateKey: DateKey | null = null;
  let reminderTime: string | null = null;

  for (let changed = true; changed; ) {
    changed = false;
    if (reminderTime === null) {
      const time = take(title, TIME, today);
      if (time) { title = time.rest; reminderTime = time.value; changed = true; }
    }
    if (dateKey === null) {
      for (const reader of DATES) {
        const date = take(title, reader, today);
        if (date) { title = date.rest; dateKey = date.value; changed = true; break; }
      }
    }
  }

  // "llamar a las 9" said in the afternoon means tomorrow.
  const dated = dateKey !== null || reminderTime !== null;
  dateKey ??= reminderTime !== null && reminderTime <= currentTime ? addDays(today, 1) : today;
  return { title, dateKey, reminderTime, dated };
}

const DAY = String.raw`(?:dom(?:ingos?)?|lun(?:es)?|mar(?:tes)?|mi[eé](?:rcoles)?|jue(?:ves)?|vie(?:rnes)?|s[aá]b(?:ados?)?)`;
const DAY_SEPARATOR = String.raw`(?:\s*,\s*(?:y\s+)?|\s+y\s+|\s+)(?:los\s+)?`;
const WORKDAYS = [1, 2, 3, 4, 5];

const readDays = (text: string) => (plain(text).match(new RegExp(String.raw`\b${DAY}\b`, "g")) ?? [])
  .map((name) => WEEKDAYS.findIndex((day) => day.startsWith(name.slice(0, 3))));

// An empty list means every day, as in the routines themselves.
const REPEATS: Reader<number[]>[] = [
  { pattern: String.raw`(?:todos los d[ií]as|cada d[ií]a|a diario|diariamente)`, read: () => [] },
  { pattern: String.raw`(?:entre semana|(?:todos )?los d[ií]as de semana)`, read: () => WORKDAYS },
  { pattern: String.raw`(?:todos )?los fines de semana`, read: () => [0, 6] },
  {
    pattern: String.raw`(?:todos los d[ií]as )?de ${DAY} a ${DAY}`,
    read: ([text]) => {
      const [from, to] = readDays(text);
      return Array.from({ length: ((to - from + 7) % 7) + 1 }, (_, index) => (from + index) % 7);
    },
  },
  // One day needs "todos los", "cada" or "los"; naming several is already a repetition.
  { pattern: String.raw`(?:todos los|cada|los) ${DAY}(?:${DAY_SEPARATOR}${DAY})*`, read: ([text]) => readDays(text) },
  { pattern: String.raw`${DAY}(?:${DAY_SEPARATOR}${DAY})+`, read: ([text]) => readDays(text) },
];

/** Reads one line: a routine when it names a repetition, otherwise a task that may have no day. */
export function parseCapture(text: string, today: DateKey, currentTime: string): Captured {
  let title = text.normalize("NFC").replace(/\s+/g, " ").trim();
  let reminderTime: string | null = null;
  let weekdays: number[] | null = null;
  for (let changed = true; changed; ) {
    changed = false;
    if (reminderTime === null) {
      const time = take(title, TIME, today);
      if (time) { title = time.rest; reminderTime = time.value; changed = true; }
    }
    if (weekdays === null) {
      for (const reader of REPEATS) {
        const repeat = take(title, reader, today);
        if (repeat) { title = repeat.rest; weekdays = repeat.value; changed = true; break; }
      }
    }
  }
  if (weekdays !== null) {
    return { kind: "ROUTINE", title, weekdays: [...new Set(weekdays)].sort((a, b) => a - b), reminderTime };
  }
  const task = parseQuickCapture(text, today, currentTime);
  return { kind: "TASK", title: task.title, dateKey: task.dated ? task.dateKey : null, reminderTime: task.reminderTime };
}

/** One thought per line, without the bullets, numbers or boxes a pasted list may bring. */
export function splitLines(text: string): string[] {
  return text.split(/\r?\n/)
    .map((line) => line.trim().replace(/^(?:[-*•–]\s+|\d{1,2}[.)]\s+)?(?:\[[ xX]?\]\s*)?/, "").trim())
    .filter(Boolean);
}
