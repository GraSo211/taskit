import type { DayCheckin, FocusSessionItem } from "./personal-types";
import type { DateKey } from "./task-time";
import type { WeekDay } from "./week-logic";

export type ReviewDay = { dateKey: DateKey; done: number; total: number; mood: number | null; minutes: number };
export type RoutineTally = { title: string; done: number; total: number };
export type WeekReview = {
  days: ReviewDay[];
  /** Percentage points gained or lost against the same weekdays of the week before; null without both. */
  change: number | null;
  best: DateKey | null;
  /** Routines done every single day they came up. */
  kept: RoutineTally[];
  /** The routine that was missed the most. */
  hardest: RoutineTally | null;
  minutes: number;
};

const tally = (days: readonly WeekDay[]) => {
  const items = days.flatMap((day) => day.items);
  return { done: items.filter((item) => item.done).length, total: items.length };
};
const share = ({ done, total }: { done: number; total: number }) => (total ? done / total : 0);

/** Looks back at a week. Only days already over are judged: today still has hours left. */
export function reviewWeek({ days, previousDays, checkins, focusSessions, todayKey }: {
  days: readonly WeekDay[];
  previousDays: readonly WeekDay[];
  checkins: readonly DayCheckin[];
  focusSessions: ReadonlyArray<Pick<FocusSessionItem, "dateKey" | "minutes">>;
  todayKey: DateKey;
}): WeekReview {
  const reviewed = days.map((day): ReviewDay => ({
    dateKey: day.dateKey,
    ...tally([day]),
    mood: checkins.find((checkin) => checkin.dateKey === day.dateKey)?.mood ?? null,
    minutes: focusSessions.reduce((sum, session) => session.dateKey === day.dateKey ? sum + session.minutes : sum, 0),
  }));
  const closed = days.filter((day) => day.dateKey < todayKey);
  const current = tally(closed);
  const before = tally(previousDays.slice(0, closed.length));

  const routines = new Map<string, RoutineTally>();
  for (const item of closed.flatMap((day) => day.items)) {
    if (item.kind !== "ROUTINE") continue;
    const routine = routines.get(item.id) ?? { title: item.title, done: 0, total: 0 };
    routines.set(item.id, { ...routine, done: routine.done + (item.done ? 1 : 0), total: routine.total + 1 });
  }
  // Once is luck: a routine needs two days to say something.
  const repeated = [...routines.values()].filter((routine) => routine.total > 1);
  const missed = repeated.filter((routine) => routine.done < routine.total)
    .sort((left, right) => share(left) - share(right) || right.total - left.total);
  const best = reviewed.filter((day) => day.dateKey <= todayKey && day.done > 0)
    .sort((left, right) => share(right) - share(left) || right.done - left.done)[0];

  return {
    days: reviewed,
    change: current.total && before.total ? Math.round((share(current) - share(before)) * 100) : null,
    best: best?.dateKey ?? null,
    kept: repeated.filter((routine) => routine.done === routine.total),
    hardest: missed[0] ?? null,
    minutes: reviewed.reduce((sum, day) => sum + day.minutes, 0),
  };
}
