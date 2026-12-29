import { revalidatePath } from "next/cache";
import { z } from "zod";

import { saveCheckin, saveFocusSession } from "@/app/actions/day";
import { createEvent } from "@/app/actions/events";
import { updateQuickTask } from "@/app/actions/quick-tasks";
import { createTask } from "@/app/actions/tasks";
import { getDashboardData, getWeekData, requireCurrentUser } from "@/lib/dal";
import type { DashboardEvent } from "@/lib/dashboard-types";
import { calendarEvents, calendarLines } from "@/lib/google-calendar";
import { createQuickTaskFor, getUserTimezone } from "@/lib/mcp-tasks";
import { getFocusSessions } from "@/lib/personal-data";
import { DAY_LINE_MAX_LENGTH, FOCUS_MAX_MINUTES, MOOD_LABELS } from "@/lib/personal-types";
import { addDays, isValidDateKey, localDateKey } from "@/lib/task-time";
import { setItemCount } from "@/lib/today-actions";
import { buildToday, type TodayItem } from "@/lib/today-logic";
import { habitsText } from "@/lib/troko-habits";
import { runListCommand } from "@/lib/troko-lists";

// What Troko can do with Taskit. The answers are short texts for its language
// model, which runs on an external service: only titles, hours and progress go
// out, also from Google Calendar. Payments, notes and descriptions never do.

const MAX_ITEMS = 25;
/** Troko keeps a session until it can send it, but one this old has a wrong clock. */
const FOCUS_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** Stands for every pending task when moving them. */
const ALL_TASKS = "*";

const title = z.string().trim().min(1).max(120);
// Troko sends every field; an empty one means it was not said.
const blank = (value: unknown) => (value === "" ? undefined : value);
const dateKey = z.preprocess(blank, z.string().refine(isValidDateKey, "La fecha va como YYYY-MM-DD").optional());
const time = z.preprocess(blank, z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, "La hora va como HH:MM").optional());

const commandSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("agenda"), date: dateKey }),
  z.object({
    action: z.literal("add"),
    kind: z.enum(["task", "routine", "event"]).default("task"),
    title,
    date: dateKey,
    time,
    // Weekdays of a routine, as "1,3,5" with 0 for Sunday; empty is every day.
    weekdays: z.string().regex(/^(?:[0-6](?:,[0-6])*)?$/, "Los días van como 1,3,5, con 0 para el domingo").default(""),
    // How long an event lasts.
    days: z.number().int().min(1).max(366).default(1),
  }),
  z.object({ action: z.literal("mark"), task: z.string().trim().min(1).max(120), done: z.boolean().default(true) }),
  // Without a date, to tomorrow.
  z.object({ action: z.literal("move"), task: z.string().trim().min(1).max(120), date: dateKey }),
  z.object({
    action: z.literal("mood"),
    // 0 when it was not said, since Troko sends every field.
    mood: z.number().int().min(0).max(5).default(0),
    line: z.string().trim().max(DAY_LINE_MAX_LENGTH).default(""),
  }).refine((day) => day.mood > 0 || day.line !== "", "Falta el ánimo o la frase del día"),
  z.object({
    action: z.literal("list"),
    op: z.enum(["read", "add", "done", "undo"]),
    list: z.string().trim().max(120).default(""),
    // Separated by ";", since "1,5 kg" has a comma.
    items: z.string().max(1000).default("").transform((text) => text.split(";").map((item) => item.trim()).filter(Boolean))
      .pipe(z.array(title).max(30)),
  }),
  // Without a name, all the routines.
  z.object({ action: z.literal("habits"), task: z.string().trim().max(120).default("") }),
  z.object({
    action: z.literal("focus"),
    // Made by Troko, so that a retry never counts twice.
    id: z.uuid(),
    minutes: z.number().int().min(1).max(FOCUS_MAX_MINUTES),
    // Seconds since the epoch.
    startedAt: z.number().int().positive(),
    task: z.string().trim().max(120).default(""),
  }),
]);

type Command = z.output<typeof commandSchema>;

function list(heading: string, lines: readonly string[]): string[] {
  if (!lines.length) return [];
  const rest = lines.length - MAX_ITEMS;
  return [heading, ...lines.slice(0, MAX_ITEMS), ...(rest > 0 ? [`(y ${rest} más)`] : [])];
}

const itemLine = (item: { id?: string; title: string; time: string | null; done: boolean; count: number; target: number }) =>
  `- ${item.done ? "[hecha]" : "[pendiente]"} ${item.time ? `${item.time} ` : ""}${item.title}` +
  `${item.target > 1 ? ` (${item.count} de ${item.target})` : ""}${item.id ? ` {id ${item.id}}` : ""}`;

/** Events that advance by themselves are not in today's list, since there is nothing to tick. */
function automaticEventLines(events: readonly DashboardEvent[]): string[] {
  return events.flatMap((event) => {
    if (event.mode !== "AUTOMATIC") return [];
    const index = event.days.findIndex((day) => day.dateKey === event.todayKey);
    if (index < 0 || event.days[index].status === "BLOCKED") return [];
    return [`- ${event.title} (día ${index + 1} de ${event.duration})`];
  });
}

/** Google may be down, and the tasks matter more. */
async function calendarSection(userId: string, dateKey: string, timezone: string): Promise<string[]> {
  try {
    const events = await calendarEvents(userId, dateKey, dateKey, timezone);
    return events ? list("Google Calendar:", calendarLines(events, dateKey, timezone)) : [];
  } catch (error) {
    console.error("[troko] calendar failed", error);
    return ["Google Calendar no respondió: puede haber eventos que no están acá."];
  }
}

async function agenda(date: string | undefined, now: Date): Promise<string> {
  const user = await requireCurrentUser();
  const timezone = await getUserTimezone(user.id);
  const todayKey = localDateKey(now, timezone);
  if (date !== undefined && date !== todayKey) {
    const [{ days }, calendar] = await Promise.all([getWeekData(now, date), calendarSection(user.id, date, timezone)]);
    const items = days.find((day) => day.dateKey === date)?.items ?? [];
    // Only today's items can be marked, so these go without an id.
    const planned = [...list("Planeado:", items.map((item) => itemLine({ ...item, id: undefined }))), ...calendar];
    return [`Día ${date} (hoy es ${todayKey})`, ...(planned.length ? planned : ["No hay nada planeado."])].join("\n");
  }

  const [data, focus, calendar] = await Promise.all([
    getDashboardData(now), getFocusSessions(todayKey, todayKey), calendarSection(user.id, todayKey, timezone),
  ]);
  const { day, week, undated } = buildToday(data);
  const focusMinutes = focus.reduce((sum, session) => sum + session.minutes, 0);
  const sections = [
    ...list("Para hoy:", day.map(itemLine)),
    ...list("Rutinas de esta semana:", week.map(itemLine)),
    ...list("Eventos en curso:", automaticEventLines(data.events)),
    ...calendar,
    ...list("Sin fecha:", undated.map(itemLine)),
  ];
  return [`Hoy es ${todayKey}`, ...(sections.length ? sections : ["No hay nada para hoy."]), ...(focusMinutes ? [`Enfoque de hoy: ${focusMinutes} min`] : [])].join("\n");
}

async function add(command: Extract<Command, { action: "add" }>, now: Date): Promise<string> {
  const user = await requireCurrentUser();
  const timezone = await getUserTimezone(user.id);
  const todayKey = localDateKey(now, timezone);
  const startDate = command.date ?? todayKey;
  if (startDate < todayKey) throw new Error(`Esa fecha ya pasó: hoy es ${todayKey}`);
  const reminderTime = command.time ?? null;
  const when = `${startDate === todayKey ? "hoy" : `el ${startDate}`}${reminderTime ? ` a las ${reminderTime}` : ""}`;

  if (command.kind === "event") {
    await createEvent({ title: command.title, startDate, reminderTime, timezone, duration: command.days, mode: "MANUAL", failurePolicy: "CONTINUE" });
    return `Evento creado: ${command.title}, desde ${when}, ${command.days} ${command.days === 1 ? "día" : "días"}`;
  }
  if (command.kind === "routine") {
    const scheduledWeekdays = command.weekdays ? command.weekdays.split(",").map(Number) : [];
    await createTask({ type: "ROUTINE", frequency: "DAILY", targetCount: 1, scheduledWeekdays, title: command.title, startDate, reminderTime, timezone });
    return `Rutina creada: ${command.title}, desde ${when}`;
  }
  await createQuickTaskFor(user.id, { title: command.title, dateKey: startDate, reminderTime }, now);
  for (const path of ["/", "/daily", "/dashboard"]) revalidatePath(path);
  return `Tarea anotada: ${command.title}, ${when}`;
}

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/** Items with that id or, since a voice assistant may not have read the list, with that title. */
function matchItems(items: readonly TodayItem[], wanted: string): TodayItem[] {
  const byId = items.find((item) => item.id === wanted);
  if (byId) return [byId];
  const name = plain(wanted);
  const exact = items.filter((item) => plain(item.title) === name);
  return exact.length ? exact : items.filter((item) => plain(item.title).includes(name));
}

function findItem(items: readonly TodayItem[], wanted: string): TodayItem {
  const matches = matchItems(items, wanted);
  if (matches.length === 1) return matches[0];
  const options = (matches.length ? matches : items).slice(0, MAX_ITEMS).map(itemLine).join("\n");
  if (!options) throw new Error("No hay nada en la lista de hoy");
  throw new Error(`${matches.length ? "Hay varias parecidas" : "No está en la lista de hoy"}. Usá el id de una de estas:\n${options}`);
}

async function mark(command: Extract<Command, { action: "mark" }>, now: Date): Promise<string> {
  const { day, week, undated } = buildToday(await getDashboardData(now));
  const item = findItem([...day, ...week, ...undated], command.task);
  if (item.done === command.done) return `${item.title} ya estaba ${command.done ? "hecha" : "pendiente"}`;
  // Something done several times a day or a week advances one at a time.
  const count = command.done ? item.count + 1 : Math.max(0, item.count - 1);
  await setItemCount(item, count);
  return `${item.title}: ${item.target > 1 ? `${count} de ${item.target}` : command.done ? "hecha" : "pendiente"}`;
}

async function move(command: Extract<Command, { action: "move" }>, now: Date): Promise<string> {
  const user = await requireCurrentUser();
  const todayKey = localDateKey(now, await getUserTimezone(user.id));
  const date = command.date ?? addDays(todayKey, 1);
  if (date < todayKey) throw new Error(`Esa fecha ya pasó: hoy es ${todayKey}`);
  const { day, week, undated } = buildToday(await getDashboardData(now));
  const all = command.task === ALL_TASKS;
  // What has no day was left without one on purpose, so it only moves by name.
  const items = all
    ? day.filter((item) => item.kind === "QUICK" && !item.done)
    : [findItem([...day, ...week, ...undated], command.task)];
  if (!items.length) return "No quedan tareas pendientes para pasar";
  for (const item of items) {
    if (item.kind !== "QUICK") throw new Error(`${item.title} es una rutina o un evento: solo se mueven las tareas`);
    if (item.done) throw new Error(`${item.title} ya está hecha`);
    await updateQuickTask({ taskId: item.id, title: item.title, reminderTime: item.time, dateKey: date });
  }
  const when = date === todayKey ? "para hoy" : date === addDays(todayKey, 1) ? "para mañana" : `para el ${date}`;
  return [`Pasadas ${when}:`, ...items.map((item) => `- ${item.title}`)].join("\n");
}

async function recordMood(command: Extract<Command, { action: "mood" }>, now: Date): Promise<string> {
  const dateKey = localDateKey(now, await getUserTimezone((await requireCurrentUser()).id));
  // What was not said keeps what the day already had.
  await saveCheckin({ dateKey, ...(command.mood ? { mood: command.mood } : {}), ...(command.line ? { line: command.line } : {}) });
  return `Anotado${command.mood ? `: ${MOOD_LABELS[command.mood - 1]}` : ""}`;
}

async function habits(command: Extract<Command, { action: "habits" }>, now: Date): Promise<string> {
  const { tasks, earlierDayStreak } = await getDashboardData(now);
  const name = plain(command.task);
  const exact = tasks.filter((task) => plain(task.title) === name);
  const wanted = exact.length ? exact : tasks.filter((task) => plain(task.title).includes(name));
  if (!wanted.length && tasks.length) {
    throw new Error(`No hay una rutina con ese nombre. Están: ${tasks.slice(0, MAX_ITEMS).map((task) => task.title).join(", ")}`);
  }
  return habitsText(tasks, wanted.slice(0, MAX_ITEMS), earlierDayStreak);
}

async function listCommand(command: Extract<Command, { action: "list" }>, now: Date): Promise<string> {
  const timezone = await getUserTimezone((await requireCurrentUser()).id);
  return runListCommand(command, { startDate: localDateKey(now, timezone), timezone });
}

async function recordFocus(command: Extract<Command, { action: "focus" }>, now: Date): Promise<string> {
  const startedAt = command.startedAt * 1000;
  if (startedAt > now.getTime() || startedAt < now.getTime() - FOCUS_MAX_AGE_MS) throw new Error("La hora de inicio no es válida");
  const timezone = await getUserTimezone((await requireCurrentUser()).id);
  // Whatever was said is kept as the title when it does not name a single task.
  let matches: TodayItem[] = [];
  if (command.task) {
    const { day, week, undated } = buildToday(await getDashboardData(now));
    matches = matchItems([...day, ...week, ...undated], command.task);
  }
  const item = matches.length === 1 ? matches[0] : null;
  await saveFocusSession({
    id: command.id, minutes: command.minutes, startedAt: new Date(startedAt).toISOString(), timezone,
    taskId: item?.id ?? null, title: item?.title ?? command.task,
  });
  return `Enfoque registrado: ${command.minutes} min${item ? ` en ${item.title}` : ""}`;
}

/** Runs one command as the user set by runAsUser() and says what happened. */
export async function runTrokoCommand(input: unknown, now = new Date()): Promise<{ ok: boolean; text: string; retry?: true }> {
  try {
    const command = commandSchema.parse(input);
    switch (command.action) {
      case "agenda": return { ok: true, text: await agenda(command.date, now) };
      case "add": return { ok: true, text: await add(command, now) };
      case "mark": return { ok: true, text: await mark(command, now) };
      case "move": return { ok: true, text: await move(command, now) };
      case "mood": return { ok: true, text: await recordMood(command, now) };
      case "habits": return { ok: true, text: await habits(command, now) };
      case "list": return { ok: true, text: await listCommand(command, now) };
      case "focus": return { ok: true, text: await recordFocus(command, now) };
    }
  } catch (error) {
    if (error instanceof z.ZodError) return { ok: false, text: `Datos inválidos: ${error.issues[0]?.message ?? ""}` };
    // Prisma errors carry query internals that are no use to Troko.
    if (!(error instanceof Error) || error.name.startsWith("PrismaClient")) {
      console.error("[troko] command failed", error);
      return { ok: false, text: "Taskit no pudo hacerlo. Probá de nuevo", retry: true };
    }
    return { ok: false, text: error.message };
  }
}
