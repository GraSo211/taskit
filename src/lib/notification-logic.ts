import { projectEvent, type EventDayOutcome, type EventFailurePolicy, type EventMode } from "./event-logic";
import { isTaskScheduledOnDate, type TaskFrequency } from "./task-logic";
import {
  addDays,
  dbDateToDateKey,
  getMondayWeekWindow,
  localDateKey,
  normalizeTimezone,
  parseDateKey,
  weekdayOfDateKey,
  type DateKey,
} from "./task-time";

export type NotificationType =
  | "DAILY_DUE"
  | "UPCOMING"
  | "OVERDUE"
  | "OVERDUE_DIGEST"
  | "WEEKLY"
  | "INACTIVITY"
  | "PAYMENT_DUE"
  | "WEEKLY_SUMMARY";

export type NotificationPreferences = {
  timezone: string;
  dailyDue: boolean;
  upcoming: boolean;
  overdue: boolean;
  weekly: boolean;
  inactivity: boolean;
  payments: boolean;
  weeklySummary: boolean;
  leadMinutes: number;
  quietStart: string;
  quietEnd: string;
  maxPerDay: number;
  inactivityDays: number;
};

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  timezone: "UTC",
  dailyDue: true,
  upcoming: true,
  overdue: true,
  weekly: true,
  inactivity: true,
  payments: true,
  weeklySummary: true,
  leadMinutes: 120,
  quietStart: "23:00",
  quietEnd: "07:00",
  maxPerDay: 5,
  inactivityDays: 3,
};

/** Local hour of the daily digest; the spec fixed it, no per-user setting yet. */
export const DIGEST_MINUTES = 20 * 60;

/** How far back a missed streak is counted; the worker must load this many days. */
export const STREAK_LOOKBACK_DAYS = 90;

export type NotifiableTask = {
  id: string;
  title: string;
  type: "ROUTINE" | "PROJECT" | "EVENT" | "ONE_OFF";
  frequency: TaskFrequency | null;
  targetCount: number;
  scheduledWeekdays: readonly number[];
  reminderTime: string | null;
  timezone: string;
  startDate: Date;
  isActive: boolean;
  undated?: boolean;
  eventMode?: EventMode | null;
  eventDuration?: number | null;
  eventFailurePolicy?: EventFailurePolicy | null;
};

export type CompletionRow = { taskId: string; dateKey: DateKey; count: number };
export type EventMarkRow = { taskId: string; dateKey: DateKey; outcome: EventDayOutcome };
export type WeeklyProgressRow = { taskId: string; weekStart: DateKey; achievedCount: number };

export type NotificationCandidate = {
  type: NotificationType;
  taskId: string;
  slotKey: string;
  title: string;
  body: string;
  url: string;
  timezone: string;
  /** Whether "Hecho" makes sense for the task behind this notice. */
  completable?: boolean;
  /** Payments that can be settled straight from the notice. */
  payments?: { id: string; title: string }[];
};

export function parseClock(value: string | null | undefined): number | null {
  if (typeof value !== "string") return null;
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

function timeZoneOffsetMs(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(
    parts.filter((part) => part.type !== "literal").map((part) => [part.type, part.value]),
  );
  const asUtc = Date.UTC(
    Number(values.year),
    Number(values.month) - 1,
    Number(values.day),
    Number(values.hour) % 24,
    Number(values.minute),
    Number(values.second),
  );
  return asUtc - date.getTime();
}

/** Convert a local date key + minutes-of-day into the matching UTC instant. */
export function zonedTimeToUtc(dateKey: DateKey, minutes: number, timeZone: string): Date {
  const { year, month, day } = parseDateKey(dateKey);
  const naive = Date.UTC(year, month - 1, day, Math.floor(minutes / 60), minutes % 60);
  const firstPass = naive - timeZoneOffsetMs(new Date(naive), timeZone);
  return new Date(naive - timeZoneOffsetMs(new Date(firstPass), timeZone));
}

export function localMinutesOfDay(now: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(now);
  const values = Object.fromEntries(
    parts.filter((part) => part.type !== "literal").map((part) => [part.type, part.value]),
  );
  return (Number(values.hour) % 24) * 60 + Number(values.minute);
}

export function isQuietHours(
  now: Date,
  timeZone: string,
  start: string | null | undefined,
  end: string | null | undefined,
): boolean {
  const from = parseClock(start);
  const to = parseClock(end);
  if (from === null || to === null || from === to) return false;
  const minutes = localMinutesOfDay(now, timeZone);
  return from < to ? minutes >= from && minutes < to : minutes >= from || minutes < to;
}

export function notificationSlotKey(type: NotificationType, taskId: string, slotKey: string): string {
  return `${type}|${taskId}|${slotKey}`;
}

function clockLabel(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

function summarizeTitles(titles: readonly string[], limit = 5): string {
  const shown = titles.slice(0, limit).map((title) => `«${title}»`);
  const rest = titles.length - shown.length;
  return rest > 0 ? `${shown.join(", ")} y ${rest} más` : shown.join(", ");
}

/**
 * Pure evaluation of every reminder rule. Deduplication, quiet hours and the
 * daily cap belong to the delivery layer; this only answers "what is due now?".
 */
export function collectNotificationCandidates(input: {
  now: Date;
  tasks: readonly NotifiableTask[];
  completions: readonly CompletionRow[];
  weeklyProgress: readonly WeeklyProgressRow[];
  /** Every mark of each event: a partial list would read as failed days. */
  eventMarks?: readonly EventMarkRow[];
  preferences: NotificationPreferences;
}): NotificationCandidate[] {
  const { now, preferences } = input;
  const leadMs = preferences.leadMinutes * 60 * 1000;
  const inactivityDays = Math.max(1, preferences.inactivityDays);

  const completionsByTask = new Map<string, Map<DateKey, number>>();
  for (const row of input.completions) {
    const byDate = completionsByTask.get(row.taskId) ?? new Map<DateKey, number>();
    byDate.set(row.dateKey, (byDate.get(row.dateKey) ?? 0) + row.count);
    completionsByTask.set(row.taskId, byDate);
  }
  const weeklyByTask = new Map<string, Map<DateKey, number>>();
  for (const row of input.weeklyProgress) {
    const byWeek = weeklyByTask.get(row.taskId) ?? new Map<DateKey, number>();
    byWeek.set(row.weekStart, row.achievedCount);
    weeklyByTask.set(row.taskId, byWeek);
  }

  const eventMarksByTask = new Map<string, EventMarkRow[]>();
  for (const row of input.eventMarks ?? []) {
    eventMarksByTask.set(row.taskId, [...(eventMarksByTask.get(row.taskId) ?? []), row]);
  }

  const candidates: NotificationCandidate[] = [];
  const pendingToday: string[] = [];

  for (const task of input.tasks) {
    if (!task.isActive || task.undated || !task.reminderTime) continue;
    const timezone = normalizeTimezone(task.timezone);
    const todayKey = localDateKey(now, timezone);
    const startKey = dbDateToDateKey(task.startDate);
    const started = todayKey >= startKey;

    const clock = parseClock(task.reminderTime);
    if (clock === null) continue;
    const dueAt = zonedTimeToUtc(todayKey, clock, timezone);
    const startAt = zonedTimeToUtc(startKey, clock, timezone);
    const done = completionsByTask.get(task.id) ?? new Map<DateKey, number>();
    const scheduleTask = { ...task, frequency: task.frequency ?? "DAILY" };
    const scheduledToday = isTaskScheduledOnDate(scheduleTask, todayKey);

    const base = { timezone, url: "/dashboard", taskId: task.id, completable: true };

    // Daily routine at its reminder time.
    if (task.frequency === "DAILY" && started && scheduledToday && now >= dueAt) {
      const doneToday = done.get(todayKey) ?? 0;
      if (doneToday < task.targetCount) {
        pendingToday.push(task.title);
        if (preferences.dailyDue) {
          candidates.push({
            ...base,
            type: "DAILY_DUE",
            slotKey: todayKey,
            title: `Tarea de hoy: ${task.title}`,
            body: `Es la hora de «${task.title}».`,
          });
        }
      }

      // Long-running miss: warn once the streak reaches the threshold, then
      // every `inactivityDays` again (bucket keeps it stateless in the log).
      // The key also names the last completed day, or a later streak would
      // reuse the buckets of an earlier one and never be sent.
      if (preferences.inactivity && doneToday < task.targetCount) {
        let missed = 0;
        let anchor = "old";
        for (let offset = 0; offset < STREAK_LOOKBACK_DAYS; offset += 1) {
          const key = addDays(todayKey, -offset);
          if (key < startKey) { anchor = startKey; break; }
          if (!isTaskScheduledOnDate(scheduleTask, key)) continue;
          if ((done.get(key) ?? 0) >= task.targetCount) { anchor = key; break; }
          missed += 1;
        }
        if (missed >= inactivityDays) {
          candidates.push({
            ...base,
            type: "INACTIVITY",
            slotKey: `${anchor}:b${Math.floor(missed / inactivityDays)}`,
            title: `«${task.title}» lleva días sin hacerse`,
            body: `Llevas ${missed} días sin completar «${task.title}». ¿La retomas hoy?`,
          });
        }
      }
    }

    // Weekly routine on its scheduled days while the week is still short.
    if (task.frequency === "WEEKLY" && started && now >= dueAt) {
      const weekdays = task.scheduledWeekdays.length ? task.scheduledWeekdays : [1];
      if (weekdays.includes(weekdayOfDateKey(todayKey)) && preferences.weekly) {
        const weekKey = getMondayWeekWindow(todayKey).start;
        const achieved = weeklyByTask.get(task.id)?.get(weekKey) ?? 0;
        if (achieved < task.targetCount) {
          candidates.push({
            ...base,
            type: "WEEKLY",
            slotKey: todayKey,
            title: `Semanal pendiente: ${task.title}`,
            body: `Llevas ${achieved}/${task.targetCount} esta semana en «${task.title}».`,
          });
        }
      }
    }

    // Time-bound tasks: events and one-off tasks with an hour. Projects are
    // derived from subtasks, so they have no "due" moment of their own.
    if (task.type !== "EVENT" && task.type !== "ONE_OFF") continue;
    const upcoming = now >= new Date(startAt.getTime() - leadMs) && now < startAt;
    let pending: boolean;
    let settled: boolean;
    let slotKey: DateKey;
    let completable: boolean;

    if (task.type === "EVENT") {
      // Each day of a manual event is ticked on its own; automatic ones complete
      // themselves, so they are announced but never overdue.
      const mode = task.eventMode ?? "MANUAL";
      const marks = eventMarksByTask.get(task.id) ?? [];
      const today = projectEvent(
        {
          startDate: startKey,
          duration: task.eventDuration ?? 1,
          timezone,
          mode,
          failurePolicy: task.eventFailurePolicy ?? "STOP",
        },
        marks,
        todayKey,
      ).days.find((day) => day.dateKey === todayKey);
      settled = marks.some((mark) => mark.dateKey === startKey);
      pending = mode === "MANUAL" && today?.status === "PENDING" && now >= dueAt;
      slotKey = todayKey;
      completable = mode === "MANUAL" && started;
    } else {
      // A task carried over from another day is completed on the day it was ticked.
      settled = done.size > 0;
      pending = !settled && started && now >= dueAt && todayKey <= addDays(startKey, 7);
      slotKey = startKey;
      completable = true;
    }

    if (pending) pendingToday.push(task.title);
    if (!settled && upcoming && preferences.upcoming) {
      const hours = Math.round(preferences.leadMinutes / 60);
      candidates.push({
        ...base,
        completable,
        type: "UPCOMING",
        slotKey: startKey,
        title: `Próximo: ${task.title}`,
        body:
          startKey === todayKey
            ? `«${task.title}» empieza a las ${task.reminderTime} (en ${hours === 0 ? "menos de 1 h" : `${hours} h`}).`
            : startKey === addDays(todayKey, 1)
              ? `«${task.title}» es mañana a las ${task.reminderTime}.`
              : `«${task.title}» es el ${startKey.slice(8)}/${startKey.slice(5, 7)} a las ${task.reminderTime}.`,
      });
    }
    if (pending && preferences.overdue) {
      candidates.push({
        ...base,
        completable,
        type: "OVERDUE",
        slotKey,
        title: `Vencida: ${task.title}`,
        body: `«${task.title}» tenía hora a las ${task.reminderTime} y sigue pendiente.`,
      });
    }
  }

  // One digest per user per day, at 20:00 in the user's timezone.
  if (preferences.overdue && pendingToday.length) {
    const digestKey = localDateKey(now, normalizeTimezone(preferences.timezone));
    const digestAt = zonedTimeToUtc(digestKey, DIGEST_MINUTES, normalizeTimezone(preferences.timezone));
    if (now >= digestAt) {
      candidates.push({
        type: "OVERDUE_DIGEST",
        taskId: "",
        slotKey: digestKey,
        title: `Pendientes de hoy (${pendingToday.length})`,
        body: `Siguen sin hacerse: ${summarizeTitles(pendingToday)}.`,
        url: "/dashboard",
        timezone: normalizeTimezone(preferences.timezone),
      });
    }
  }

  return candidates;
}

export { clockLabel };
