import ICAL from "ical.js";

import { prisma } from "@/lib/prisma";
import { clockLabel, localMinutesOfDay } from "@/lib/notification-logic";
import { addDays, dateKeyToDbDate, localDateKey, type DateKey } from "@/lib/task-time";

// Google Calendar through the secret iCal address that every calendar has: it
// needs no Google permission and only reads. Whoever has the address can read
// the calendar, so it never leaves the server.

const TIMEOUT_MS = 8000;
const MAX_BYTES = 8 * 1024 * 1024;
/** A daily event of the last thirty years; more than that is a broken rule. */
const MAX_REPETITIONS = 12_000;
const DAY_MS = 24 * 60 * 60 * 1000;

export type CalendarEvent = {
  id: string;
  title: string;
  /** Null when it lasts the whole day. */
  startsAt: Date | null;
  endsAt: Date | null;
  /** First and last day, both included. */
  firstDay: DateKey;
  lastDay: DateKey;
};

/** The address when it is one of Google's private or public iCal addresses, or null. */
export function normalizeCalendarUrl(input: string): string | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  // Only Google's: the server downloads it, so any other address could reach where it should not.
  const valid = url.protocol === "https:" && url.hostname === "calendar.google.com" && !url.port && !url.username
    && /^\/calendar\/ical\/[^/]+\/(?:private-[^/]+|public)\/(?:basic|full)\.ics$/.test(url.pathname);
  return valid ? `https://calendar.google.com${url.pathname}` : null;
}

async function download(url: string): Promise<string> {
  const response = await fetch(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok || !response.body) throw new Error(`Google Calendar answered ${response.status}`);
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.byteLength;
    if (size > MAX_BYTES) throw new Error("The calendar is too big");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

/** Events between two days, both included, with the repetitions expanded. Those the owner declined are left out. */
export function eventsBetween(ics: string, first: DateKey, last: DateKey, timezone: string, owner = ""): CalendarEvent[] {
  const root = new ICAL.Component(ICAL.parse(ics));
  const all = root.getAllSubcomponents("vevent").map((component) => new ICAL.Event(component));
  // A day more on each side, since the days of the user are not those of UTC.
  const from = dateKeyToDbDate(first).getTime() - DAY_MS;
  const to = dateKeyToDbDate(last).getTime() + 2 * DAY_MS;

  const declined = (event: ICAL.Event) => event.component.getAllProperties("attendee").some((attendee) =>
    String(attendee.getFirstValue()).toLowerCase() === `mailto:${owner.toLowerCase()}` && attendee.getFirstParameter("partstat") === "DECLINED");
  const hidden = (event: ICAL.Event) => event.component.getFirstPropertyValue("status") === "CANCELLED" || declined(event);

  // A repetition that was changed comes as an event of its own.
  const changed = new Set(all.flatMap((event) => event.recurrenceId ? [`${event.uid} ${event.recurrenceId.toUnixTime()}`] : []));
  const found: CalendarEvent[] = [];
  const push = (event: ICAL.Event, start: ICAL.Time, end: ICAL.Time) => {
    const title = event.summary?.trim() || "Sin título";
    if (start.isDate) {
      // The end of an event of whole days is the day after.
      const firstDay = start.toString();
      const lastDay = end.compare(start) > 0 ? addDays(end.toString(), -1) : firstDay;
      if (firstDay <= last && lastDay >= first) found.push({ id: `${event.uid} ${firstDay}`, title, startsAt: null, endsAt: null, firstDay, lastDay });
      return;
    }
    const startsAt = new Date(start.toUnixTime() * 1000);
    const endsAt = new Date(end.toUnixTime() * 1000);
    const firstDay = localDateKey(startsAt, timezone);
    const lastDay = localDateKey(new Date(Math.max(startsAt.getTime(), endsAt.getTime() - 1)), timezone);
    if (firstDay <= last && lastDay >= first) found.push({ id: `${event.uid} ${start.toUnixTime()}`, title, startsAt, endsAt, firstDay, lastDay });
  };

  for (const event of all) {
    if (!event.startDate || hidden(event)) continue;
    if (!event.isRecurring() || event.recurrenceId) {
      push(event, event.startDate, event.endDate);
      continue;
    }
    const length = event.endDate.toUnixTime() - event.startDate.toUnixTime();
    const repetitions = event.iterator();
    for (let count = 0; count < MAX_REPETITIONS; count += 1) {
      const start = repetitions.next();
      if (!start || start.toUnixTime() * 1000 >= to) break;
      if ((start.toUnixTime() + length) * 1000 < from || changed.has(`${event.uid} ${start.toUnixTime()}`)) continue;
      const end = start.clone();
      end.addDuration(event.duration);
      push(event, start, end);
    }
  }
  return found.sort((left, right) => (left.startsAt?.getTime() ?? 0) - (right.startsAt?.getTime() ?? 0) || left.title.localeCompare(right.title));
}

/** The address carries the calendar's name, which for the main one is the email of its owner. */
const ownerOf = (url: string) => decodeURIComponent(url.split("/")[5] ?? "");

async function savedCalendar(userId: string): Promise<string | null> {
  const device = await prisma.trokoDevice.findUnique({ where: { userId }, select: { calendarUrl: true } });
  return device?.calendarUrl ?? null;
}

/** Null without a calendar. Throws when Google does not answer. */
export async function calendarEvents(userId: string, first: DateKey, last: DateKey, timezone: string): Promise<CalendarEvent[] | null> {
  const url = await savedCalendar(userId);
  return url ? eventsBetween(await download(url), first, last, timezone, ownerOf(url)) : null;
}

export type CalendarProblem = "address" | "unreadable" | "unlinked";

/** Checks the address by reading it before saving it. */
export async function saveCalendar(userId: string, input: string): Promise<{ ok: true } | { ok: false; problem: CalendarProblem }> {
  const calendarUrl = normalizeCalendarUrl(input);
  if (!calendarUrl) return { ok: false, problem: "address" };
  try {
    ICAL.parse(await download(calendarUrl));
  } catch {
    // The error could carry the address.
    console.error("[calendar] could not read a new address");
    return { ok: false, problem: "unreadable" };
  }
  const { count } = await prisma.trokoDevice.updateMany({ where: { userId }, data: { calendarUrl } });
  return count ? { ok: true } : { ok: false, problem: "unlinked" };
}

export async function removeCalendar(userId: string): Promise<void> {
  await prisma.trokoDevice.updateMany({ where: { userId }, data: { calendarUrl: null } });
}

export async function hasCalendar(userId: string): Promise<boolean> {
  return (await savedCalendar(userId)) !== null;
}

/** One line for each event of a day, with its hours if it has any. */
export function calendarLines(events: readonly CalendarEvent[], dateKey: DateKey, timezone: string): string[] {
  const clock = (date: Date) => clockLabel(localMinutesOfDay(date, timezone));
  return events.filter((event) => event.firstDay <= dateKey && event.lastDay >= dateKey).map((event) => {
    if (!event.startsAt || !event.endsAt) return `- Todo el día: ${event.title}`;
    if (event.firstDay < dateKey) return `- ${event.title} (empezó antes)`;
    const end = event.lastDay === dateKey && event.endsAt > event.startsAt ? ` a ${clock(event.endsAt)}` : "";
    return `- ${clock(event.startsAt)}${end} ${event.title}`;
  });
}

export type UpcomingEvent = { id: string; title: string; startsAt: number };

/** What GraCo warns about by itself, since it asks too seldom to be told on time. */
export async function upcomingEvents(userId: string, timezone: string, now = new Date(), hours = 3): Promise<UpcomingEvent[] | null> {
  const until = new Date(now.getTime() + hours * 60 * 60 * 1000);
  const events = await calendarEvents(userId, localDateKey(now, timezone), localDateKey(until, timezone), timezone);
  return events?.flatMap(({ id, title, startsAt }) =>
    startsAt && startsAt > now && startsAt <= until ? [{ id, title, startsAt: startsAt.getTime() / 1000 }] : []).slice(0, 10) ?? null;
}
