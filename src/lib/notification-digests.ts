import {
  zonedTimeToUtc,
  type CompletionRow,
  type NotifiableTask,
  type NotificationCandidate,
  type WeeklyProgressRow,
} from "./notification-logic";
import {
  addMonths,
  dueDateKeyForMonth,
  formatARS,
  monthKeyFromDateKey,
  paymentOccursInMonth,
  PAYMENTS_TIMEZONE,
  todayKeyFor,
} from "./payment-logic";
import { isTaskScheduledOnDate } from "./task-logic";
import { addDays, dbDateToDateKey, getMondayWeekWindow, localDateKey, weekdayOfDateKey, type DateKey } from "./task-time";

// Notices that are not about a single task: payments about to be due and the
// Sunday summary. Pure, like notification-logic; the worker sends them.

/** Payments are announced in the morning, not on the first tick after quiet hours. */
export const PAYMENT_NOTICE_MINUTES = 10 * 60;
export const WEEKLY_SUMMARY_MINUTES = 19 * 60;
/** How many days after the due date the single "overdue" notice can still go out. */
const LATE_DAYS = 3;

export type PaymentRecord = {
  id: string;
  title: string;
  kind: string;
  amount: number;
  dueDay: number | null;
  startMonth: string;
  installmentsTotal: number | null;
  months: readonly { monthKey: string; amount: number | null; paidAt: Date | null }[];
};

export type PaymentOccurrence = {
  id: string;
  title: string;
  amount: number;
  monthKey: string;
  dueDateKey: DateKey | null;
  paid: boolean;
};

/** The months a notice may talk about: overdue ones reach back, upcoming ones forward. */
export function paymentNoticeMonths(now: Date): string[] {
  const current = monthKeyFromDateKey(todayKeyFor(now));
  return [addMonths(current, -1), current, addMonths(current, 1)];
}

export function paymentOccurrences(
  payments: readonly PaymentRecord[],
  monthKeys: readonly string[],
): PaymentOccurrence[] {
  return monthKeys.flatMap((monthKey) =>
    payments.filter((payment) => paymentOccursInMonth(payment, monthKey)).map((payment) => {
      const month = payment.months.find((row) => row.monthKey === monthKey);
      return {
        id: payment.id,
        title: payment.title,
        amount: month?.amount ?? payment.amount,
        monthKey,
        dueDateKey: dueDateKeyForMonth(monthKey, payment.dueDay),
        paid: month?.paidAt != null,
      };
    }),
  );
}

const sumAmounts = (items: readonly PaymentOccurrence[]) => items.reduce((total, item) => total + item.amount, 0);

/** One notice per due date and moment, so ten payments on the 10th are one message. */
export function collectPaymentCandidates(now: Date, occurrences: readonly PaymentOccurrence[]): NotificationCandidate[] {
  const todayKey = todayKeyFor(now);
  if (now < zonedTimeToUtc(todayKey, PAYMENT_NOTICE_MINUTES, PAYMENTS_TIMEZONE)) return [];

  const candidates: NotificationCandidate[] = [];
  for (let offset = -LATE_DAYS; offset <= 1; offset += 1) {
    const dueKey = addDays(todayKey, offset);
    const due = occurrences.filter((item) => !item.paid && item.dueDateKey === dueKey);
    if (!due.length) continue;
    const one = due.length === 1;
    const subject = one ? due[0].title : `${due.length} pagos`;
    const [moment, title] =
      offset === 1 ? ["eve", `Mañana ${one ? "vence" : "vencen"} ${subject}`]
      : offset === 0 ? ["due", `Hoy ${one ? "vence" : "vencen"} ${subject}`]
      : ["late", `${one ? "Venció" : "Vencieron"} ${subject} el ${shortDate(dueKey)}`];
    candidates.push({
      type: "PAYMENT_DUE",
      taskId: "",
      slotKey: `${dueKey}:${moment}`,
      title,
      body: one
        ? formatARS(due[0].amount)
        : [...due.map((item) => `${item.title}: ${formatARS(item.amount)}`), `Total: ${formatARS(sumAmounts(due))}`].join("\n"),
      url: `/pagos?month=${monthKeyFromDateKey(dueKey)}`,
      timezone: PAYMENTS_TIMEZONE,
      payments: due.map(({ id, title: name }) => ({ id, title: name })),
    });
  }
  return candidates;
}

/** The month a payment notice refers to, whatever the date when its button is pressed. */
export function paymentNoticeMonth(slotKey: string): string {
  return monthKeyFromDateKey(slotKey);
}

function shortDate(dateKey: DateKey): string {
  return `${Number(dateKey.slice(8))}/${Number(dateKey.slice(5, 7))}`;
}

export function buildWeeklySummary(input: {
  now: Date;
  timezone: string;
  tasks: readonly NotifiableTask[];
  completions: readonly CompletionRow[];
  weeklyProgress: readonly WeeklyProgressRow[];
  payments: readonly PaymentOccurrence[];
}): NotificationCandidate | null {
  const { now, timezone } = input;
  const todayKey = localDateKey(now, timezone);
  if (weekdayOfDateKey(todayKey) !== 0) return null;
  if (now < zonedTimeToUtc(todayKey, WEEKLY_SUMMARY_MINUTES, timezone)) return null;

  const weekStart = getMondayWeekWindow(todayKey).start;
  const weekDays = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
  const counts = new Map(input.completions.map((row) => [`${row.taskId}|${row.dateKey}`, row.count]));

  let routineDone = 0;
  let routineDue = 0;
  let goalsDone = 0;
  let goals = 0;
  let quickDone = 0;
  let quickPending = 0;
  const stuck: { title: string; done: number; target: number }[] = [];

  for (const task of input.tasks) {
    if (!task.isActive) continue;
    const startKey = dbDateToDateKey(task.startDate);
    if (task.type === "ROUTINE" && task.frequency === "DAILY") {
      const schedule = { ...task, frequency: "DAILY" as const };
      let done = 0;
      let due = 0;
      for (const day of weekDays) {
        if (day < startKey || !isTaskScheduledOnDate(schedule, day)) continue;
        const completed = (counts.get(`${task.id}|${day}`) ?? 0) >= task.targetCount;
        // Sunday is not over yet: count it when done, never against the user.
        if (day === todayKey && !completed) continue;
        due += 1;
        if (completed) done += 1;
      }
      routineDone += done;
      routineDue += due;
      if (due >= 2 && done * 2 < due) stuck.push({ title: task.title, done, target: due });
    } else if (task.type === "ROUTINE" && task.frequency === "WEEKLY") {
      if (startKey > todayKey) continue;
      const done = input.weeklyProgress.find((row) => row.taskId === task.id && row.weekStart === weekStart)?.achievedCount ?? 0;
      goals += 1;
      if (done >= task.targetCount) goalsDone += 1;
      else if (done * 2 < task.targetCount) stuck.push({ title: task.title, done, target: task.targetCount });
    } else if (task.type === "ONE_OFF") {
      const done = input.completions.filter((row) => row.taskId === task.id);
      if (done.some((row) => weekDays.includes(row.dateKey))) quickDone += 1;
      else if (!done.length && !task.undated && weekDays.includes(startKey)) quickPending += 1;
    }
  }

  const lines: string[] = [];
  if (routineDue) lines.push(`Rutinas: ${routineDone} de ${routineDue}.`);
  if (goals) lines.push(`Metas semanales: ${goalsDone} de ${goals}.`);
  if (quickDone || quickPending) {
    lines.push(`Tareas rápidas: ${quickDone} ${quickDone === 1 ? "hecha" : "hechas"}${quickPending ? `, ${quickPending} sin hacer` : ""}.`);
  }
  if (stuck.length) {
    stuck.sort((left, right) => left.done / left.target - right.done / right.target);
    lines.push(`Se atascó: ${stuck.slice(0, 3).map((item) => `«${item.title}» (${item.done} de ${item.target})`).join(", ")}.`);
  }

  const unpaid = input.payments.filter((item) => !item.paid);
  const nextWeek = unpaid
    .filter((item) => item.dueDateKey !== null && item.dueDateKey > todayKey && item.dueDateKey <= addDays(todayKey, 7))
    .sort((left, right) => (left.dueDateKey ?? "").localeCompare(right.dueDateKey ?? ""));
  if (nextWeek.length) {
    lines.push(`Vence la semana que viene (${formatARS(sumAmounts(nextWeek))}): ${nextWeek.map((item) => `${item.title} el ${shortDate(item.dueDateKey as DateKey)}`).join(", ")}.`);
  }
  const undated = unpaid.filter((item) => item.dueDateKey === null && item.monthKey === monthKeyFromDateKey(todayKeyFor(now)));
  if (undated.length) {
    lines.push(`Sin pagar este mes y sin día de vencimiento: ${undated.length} (${formatARS(sumAmounts(undated))}).`);
  }
  if (!lines.length) return null;

  return {
    type: "WEEKLY_SUMMARY",
    taskId: "",
    slotKey: weekStart,
    title: "Tu semana",
    body: lines.join("\n"),
    url: "/weekly",
    timezone,
  };
}
