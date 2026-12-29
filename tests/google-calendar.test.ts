import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ findUnique: vi.fn(), updateMany: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { trokoDevice: { findUnique: mocks.findUnique, updateMany: mocks.updateMany } } }));

const { calendarLines, eventsBetween, normalizeCalendarUrl, saveCalendar, upcomingEvents } = await import("@/lib/google-calendar");

const ZONE = "America/Argentina/Buenos_Aires";
const URL_OK = "https://calendar.google.com/calendar/ical/yo%40example.com/private-abc123/basic.ics";
const event = (...lines: string[]) => ["BEGIN:VEVENT", ...lines, "END:VEVENT"];
const calendar = (...events: string[][]) => [
  "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Google Inc//Google Calendar 70.9054//EN",
  "BEGIN:VTIMEZONE", `TZID:${ZONE}`, "BEGIN:STANDARD", "TZOFFSETFROM:-0300", "TZOFFSETTO:-0300", "TZNAME:-03", "DTSTART:19700101T000000", "END:STANDARD", "END:VTIMEZONE",
  "BEGIN:VTIMEZONE", "TZID:Europe/Madrid",
  "BEGIN:DAYLIGHT", "TZOFFSETFROM:+0100", "TZOFFSETTO:+0200", "DTSTART:19700329T020000", "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU", "END:DAYLIGHT",
  "BEGIN:STANDARD", "TZOFFSETFROM:+0200", "TZOFFSETTO:+0100", "DTSTART:19701025T030000", "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU", "END:STANDARD", "END:VTIMEZONE",
  ...events.flat(), "END:VCALENDAR",
].join("\r\n");

// Mondays at 10 since November, with the 21st cancelled and the 28th moved to 16:00 of the 29th.
const weekly = [
  event("UID:gym", "SUMMARY:Gimnasio", `DTSTART;TZID=${ZONE}:20261102T100000`, `DTEND;TZID=${ZONE}:20261102T110000`, "RRULE:FREQ=WEEKLY;BYDAY=MO", `EXDATE;TZID=${ZONE}:20261221T100000`),
  event("UID:gym", `RECURRENCE-ID;TZID=${ZONE}:20261228T100000`, "SUMMARY:Gimnasio movido", `DTSTART;TZID=${ZONE}:20261229T160000`, `DTEND;TZID=${ZONE}:20261229T170000`),
];
const lines = (ics: string, day: string) => calendarLines(eventsBetween(ics, day, day, ZONE, "yo@example.com"), day, ZONE);

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  mocks.findUnique.mockResolvedValue({ calendarUrl: URL_OK });
  mocks.updateMany.mockResolvedValue({ count: 1 });
});

describe("normalizeCalendarUrl", () => {
  it("takes only Google's iCal addresses", () => {
    expect(normalizeCalendarUrl(` ${URL_OK}?x=1 `)).toBe(URL_OK);
    for (const bad of [
      "", "hola", URL_OK.replace("https", "http"), "https://calendar.google.com/calendar/embed?src=yo", "https://calendar.google.com.evil.test/calendar/ical/a/public/basic.ics",
      "https://user@calendar.google.com/calendar/ical/a/public/basic.ics", "http://169.254.169.254/calendar/ical/a/public/basic.ics", "https://calendar.google.com/calendar/ical/a/../../x/basic.ics",
    ]) expect(normalizeCalendarUrl(bad)).toBeNull();
  });
});

describe("eventsBetween", () => {
  it("reads hours, whole days and events that cross midnight in the user's zone", () => {
    const ics = calendar(
      event("UID:a", "SUMMARY:Dentista", "DTSTART:20261228T200000Z", "DTEND:20261228T203000Z"),
      event("UID:b", "SUMMARY:Feriado", "DTSTART;VALUE=DATE:20261228", "DTEND;VALUE=DATE:20261229"),
      event("UID:c", "SUMMARY:Viaje", "DTSTART;VALUE=DATE:20261226", "DTEND;VALUE=DATE:20261230"),
      event("UID:d", "SUMMARY:Fiesta", "DTSTART:20261229T010000Z", "DTEND:20261229T060000Z"),
      event("UID:e", "SUMMARY:Llamada", "DTSTART;TZID=Europe/Madrid:20261228T150000", "DTEND;TZID=Europe/Madrid:20261228T160000"),
    );
    expect(lines(ics, "2026-12-28")).toEqual(["- Todo el día: Feriado", "- Todo el día: Viaje", "- 11:00 a 12:00 Llamada", "- 17:00 a 17:30 Dentista", "- 22:00 Fiesta"]);
    expect(lines(ics, "2026-12-29")).toEqual(["- Todo el día: Viaje", "- Fiesta (empezó antes)"]);
    expect(lines(ics, "2026-12-30")).toEqual([]);
  });

  it("expands repetitions, with the ones that were cancelled or changed", () => {
    const ics = calendar(...weekly);
    expect(lines(ics, "2026-12-14")).toEqual(["- 10:00 a 11:00 Gimnasio"]);
    expect(lines(ics, "2026-12-21")).toEqual([]);
    expect(lines(ics, "2026-12-28")).toEqual([]);
    expect(lines(ics, "2026-12-29")).toEqual(["- 16:00 a 17:00 Gimnasio movido"]);
    expect(lines(ics, "2027-01-04")).toEqual(["- 10:00 a 11:00 Gimnasio"]);
  });

  it("leaves out what was cancelled or declined", () => {
    const times = ["DTSTART:20261228T200000Z", "DTEND:20261228T203000Z"];
    const ics = calendar(
      event("UID:a", "SUMMARY:No", "STATUS:CANCELLED", ...times),
      event("UID:b", "SUMMARY:Tampoco", "ATTENDEE;PARTSTAT=DECLINED:mailto:yo@example.com", ...times),
      event("UID:c", "SUMMARY:Sí", "ATTENDEE;PARTSTAT=DECLINED:mailto:otra@example.com", ...times),
    );
    expect(lines(ics, "2026-12-28")).toEqual(["- 17:00 a 17:30 Sí"]);
  });

  it("reads an old daily event quickly", () => {
    const ics = calendar(event("UID:a", "SUMMARY:Pastilla", `DTSTART;TZID=${ZONE}:20060101T080000`, `DTEND;TZID=${ZONE}:20060101T081000`, "RRULE:FREQ=DAILY"));
    expect(lines(ics, "2026-12-28")).toEqual(["- 08:00 a 08:10 Pastilla"]);
  });
});

describe("the saved calendar", () => {
  const answer = (body: string, status = 200) => vi.stubGlobal("fetch", vi.fn(async () => new Response(body, { status })));

  it("gives what starts soon, once each", async () => {
    answer(calendar(...weekly, event("UID:b", "SUMMARY:Feriado", "DTSTART;VALUE=DATE:20261229", "DTEND;VALUE=DATE:20261230")));
    const now = new Date("2026-12-29T17:00:00Z"); // 14:00 there.
    expect(await upcomingEvents("u1", ZONE, now)).toEqual([{ id: expect.any(String), title: "Gimnasio movido", startsAt: Date.parse("2026-12-29T19:00:00Z") / 1000 }]);
    expect(await upcomingEvents("u1", ZONE, now, 1)).toEqual([]);
    mocks.findUnique.mockResolvedValue({ calendarUrl: null });
    expect(await upcomingEvents("u1", ZONE, now)).toBeNull();
  });

  it("saves an address only after reading it", async () => {
    expect(await saveCalendar("u1", "https://example.com/a.ics")).toEqual({ ok: false, problem: "address" });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    answer("Not found", 404);
    expect(await saveCalendar("u1", URL_OK)).toEqual({ ok: false, problem: "unreadable" });
    answer("<html>");
    expect(await saveCalendar("u1", URL_OK)).toEqual({ ok: false, problem: "unreadable" });
    expect(mocks.updateMany).not.toHaveBeenCalled();
    answer(calendar(...weekly));
    expect(await saveCalendar("u1", URL_OK)).toEqual({ ok: true });
    mocks.updateMany.mockResolvedValue({ count: 0 });
    expect(await saveCalendar("u1", URL_OK)).toEqual({ ok: false, problem: "unlinked" });
  });
});
