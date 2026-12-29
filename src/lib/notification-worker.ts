import { sendNotification, setVapidDetails } from "web-push";

import { prisma } from "@/lib/prisma";
import {
  buildWeeklySummary,
  collectPaymentCandidates,
  paymentNoticeMonths,
  paymentOccurrences,
} from "@/lib/notification-digests";
import {
  collectNotificationCandidates,
  isQuietHours,
  notificationSlotKey,
  STREAK_LOOKBACK_DAYS,
  zonedTimeToUtc,
  type NotificationCandidate,
} from "@/lib/notification-logic";
import { toPreferences } from "@/lib/notification-preferences";
import { sendTelegramMessage, type TelegramButton } from "@/lib/telegram";
import { isTrokoOnline, TROKO_SKIPPED_TYPES } from "@/lib/troko-link";
import {
  addDays,
  dateKeyToDbDate,
  dbDateToDateKey,
  getMondayWeekWindow,
  localDateKey,
} from "@/lib/task-time";

// Long enough to cover every notice that stays due for several days.
const LOG_LOOKBACK_MS = 15 * 24 * 60 * 60 * 1000;

// They have their own rhythm (a few a month, one a week, one each evening): a day
// full of routine reminders must not swallow them, nor the other way around.
const OUTSIDE_DAILY_CAP: ReadonlySet<string> = new Set(["PAYMENT_DUE", "WEEKLY_SUMMARY", "OVERDUE_DIGEST"]);

export type SkipReason = "alreadySent" | "snoozed" | "dailyCap" | "quietHours" | "concurrentTick" | "noChannel";

export type TickResult = {
  users: number;
  /** Users with notices on but no linked channel; their candidates are not evaluated. */
  usersWithoutChannel: number;
  candidates: number;
  sent: number;
  skipped: number;
  /** Adds up to `skipped`. */
  skippedBy: Record<SkipReason, number>;
  errors: number;
};

// The task id and slot are enough to find the notice; titles are private and stay out of the logs.
function skip(tick: TickResult, candidate: NotificationCandidate, reason: SkipReason): void {
  tick.skipped += 1;
  tick.skippedBy[reason] += 1;
  console.info(
    "notification skipped",
    JSON.stringify({ reason, type: candidate.type, taskId: candidate.taskId, slotKey: candidate.slotKey }),
  );
}

function configurePush(): boolean {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return false;
  setVapidDetails(
    process.env.VAPID_SUBJECT || "mailto:noreply@taskit.local",
    publicKey,
    privateKey,
  );
  return true;
}

type PreferenceRow = Parameters<typeof toPreferences>[0] & {
  userId: string;
  pushEnabled: boolean;
  telegramEnabled: boolean;
};

async function deliverPush(
  subscriptions: { endpoint: string; p256dh: string; auth: string }[],
  candidate: NotificationCandidate,
): Promise<boolean> {
  const payload = JSON.stringify({
    title: candidate.title,
    body: candidate.body,
    url: candidate.url,
  });
  const results = await Promise.allSettled(
    subscriptions.map((subscription) =>
      sendNotification(
        { endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
        payload,
      ),
    ),
  );

  let delivered = false;
  for (const [index, result] of results.entries()) {
    if (result.status === "fulfilled") {
      delivered = true;
      continue;
    }
    const statusCode = (result.reason as { statusCode?: number } | null)?.statusCode;
    if (statusCode === 404 || statusCode === 410) {
      await prisma.pushSubscription
        .delete({ where: { endpoint: subscriptions[index].endpoint } })
        .catch(() => undefined);
    }
  }
  return delivered;
}

function noticeButtons(candidate: NotificationCandidate, logId: string): TelegramButton[][] {
  const snooze = { text: "Posponer 1h", callback_data: `snooze:${logId}` };
  if (candidate.payments) {
    return [
      ...candidate.payments.map((payment) => [
        { text: `Pagado: ${payment.title}`.slice(0, 60), callback_data: `pay:${logId}:${payment.id}` },
      ]),
      [snooze],
    ];
  }
  if (!candidate.taskId) return [];
  return [candidate.completable ? [{ text: "Hecho", callback_data: `done:${logId}` }, snooze] : [snooze]];
}

async function runForUser(preference: PreferenceRow, now: Date, tick: TickResult): Promise<void> {
  const tasks = await prisma.task.findMany({
    where: { userId: preference.userId, isActive: true, deletedAt: null },
    select: {
      id: true,
      title: true,
      type: true,
      frequency: true,
      targetCount: true,
      scheduledWeekdays: true,
      reminderTime: true,
      timezone: true,
      startDate: true,
      isActive: true,
      undated: true,
      eventMode: true,
      eventDuration: true,
      eventFailurePolicy: true,
    },
  });

  const [telegramLink, subscriptions, trokoOnline] = await Promise.all([
    preference.telegramEnabled
      ? prisma.telegramLink.findUnique({ where: { userId: preference.userId }, select: { chatId: true } })
      : Promise.resolve(null),
    preference.pushEnabled
      ? prisma.pushSubscription.findMany({
          where: { userId: preference.userId },
          select: { endpoint: true, p256dh: true, auth: true },
        })
      : Promise.resolve([]),
    isTrokoOnline(preference.userId, now),
  ]);
  const pushReady = subscriptions.length > 0 && configurePush();
  const channels: ("TELEGRAM" | "PUSH" | "TROKO")[] = [];
  if (telegramLink) channels.push("TELEGRAM");
  if (pushReady) channels.push("PUSH");
  if (trokoOnline) channels.push("TROKO");
  if (!channels.length) {
    tick.usersWithoutChannel += 1;
    return;
  }

  const taskIds = tasks.map((task) => task.id);
  const todayKey = localDateKey(now, preference.timezone);
  const lookbackKey = addDays(todayKey, -STREAK_LOOKBACK_DAYS);

  const paymentMonths = paymentNoticeMonths(now);

  const [completionRows, weeklyRows, eventMarkRows, payments, logs] = await Promise.all([
    prisma.taskCompletion.findMany({
      where: { taskId: { in: taskIds }, date: { gte: dateKeyToDbDate(lookbackKey) } },
      select: { taskId: true, date: true, count: true },
    }),
    prisma.weeklyTaskProgress.findMany({
      where: { taskId: { in: taskIds }, weekStart: { gte: dateKeyToDbDate(getMondayWeekWindow(lookbackKey).start) } },
      select: { taskId: true, weekStart: true, achievedCount: true },
    }),
    prisma.eventDayMark.findMany({
      where: { taskId: { in: taskIds } },
      select: { taskId: true, date: true, outcome: true },
    }),
    prisma.payment.findMany({
      where: { userId: preference.userId, active: true },
      select: {
        id: true,
        title: true,
        kind: true,
        amount: true,
        dueDay: true,
        startMonth: true,
        installmentsTotal: true,
        months: {
          where: { monthKey: { in: paymentMonths } },
          select: { monthKey: true, amount: true, paidAt: true },
        },
      },
      orderBy: { title: "asc" },
    }),
    prisma.notificationLog.findMany({
      where: { userId: preference.userId, sentAt: { gte: new Date(now.getTime() - LOG_LOOKBACK_MS) } },
      select: { id: true, type: true, taskId: true, slotKey: true, snoozedUntil: true, sentAt: true },
    }),
  ]);

  const preferences = toPreferences(preference);
  const completions = completionRows.map((row) => ({
    taskId: row.taskId,
    dateKey: dbDateToDateKey(row.date),
    count: row.count,
  }));
  const weeklyProgress = weeklyRows.map((row) => ({
    taskId: row.taskId,
    weekStart: dbDateToDateKey(row.weekStart),
    achievedCount: row.achievedCount,
  }));
  const occurrences = paymentOccurrences(payments, paymentMonths);
  const summary = preferences.weeklySummary
    ? buildWeeklySummary({ now, timezone: preferences.timezone, tasks, completions, weeklyProgress, payments: occurrences })
    : null;
  const candidates = [
    ...(preferences.payments ? collectPaymentCandidates(now, occurrences) : []),
    ...(summary ? [summary] : []),
    ...collectNotificationCandidates({
      now,
      tasks,
      completions,
      weeklyProgress,
      eventMarks: eventMarkRows.map((row) => ({
        taskId: row.taskId,
        dateKey: dbDateToDateKey(row.date),
        outcome: row.outcome,
      })),
      preferences,
    }),
  ];
  tick.candidates += candidates.length;
  if (!candidates.length) return;

  const logsBySlot = new Map(
    logs.map((log) => [notificationSlotKey(log.type, log.taskId, log.slotKey), log]),
  );
  const dayStart = zonedTimeToUtc(todayKey, 0, preference.timezone);
  let sentToday = logs.filter((log) => log.sentAt >= dayStart && !OUTSIDE_DAILY_CAP.has(log.type)).length;

  for (const candidate of candidates) {
    const toTroko = channels.includes("TROKO") && !TROKO_SKIPPED_TYPES.has(candidate.type);
    if (!toTroko && channels.every((channel) => channel === "TROKO")) {
      skip(tick, candidate, "noChannel");
      continue;
    }
    const key = notificationSlotKey(candidate.type, candidate.taskId, candidate.slotKey);
    const existing = logsBySlot.get(key);
    if (existing && (!existing.snoozedUntil || existing.snoozedUntil > now)) {
      skip(tick, candidate, existing.snoozedUntil ? "snoozed" : "alreadySent");
      continue;
    }
    const capped = !OUTSIDE_DAILY_CAP.has(candidate.type);
    if (capped && sentToday >= preference.maxPerDay) {
      skip(tick, candidate, "dailyCap");
      continue;
    }
    if (isQuietHours(now, candidate.timezone, preference.quietStart, preference.quietEnd)) {
      skip(tick, candidate, "quietHours");
      continue;
    }

    let logId: string;
    try {
      logId = existing
        ? (
            await prisma.notificationLog.update({
              where: { id: existing.id },
              data: { snoozedUntil: null, sentAt: now, title: candidate.title, body: candidate.body },
            })
          ).id
        : (
            await prisma.notificationLog.create({
              data: {
                userId: preference.userId,
                type: candidate.type,
                taskId: candidate.taskId,
                slotKey: candidate.slotKey,
                title: candidate.title,
                body: candidate.body,
              },
              select: { id: true },
            })
          ).id;
    } catch (error) {
      if ((error as { code?: string } | null)?.code === "P2002") {
        // Another tick created the same slot first.
        skip(tick, candidate, "concurrentTick");
      } else {
        tick.errors += 1;
        console.error("notification log write failed", error);
      }
      continue;
    }

    const delivered: string[] = [];

    if (channels.includes("TELEGRAM") && telegramLink) {
      const ok = await sendTelegramMessage(
        telegramLink.chatId,
        `${candidate.title}\n${candidate.body}`,
        noticeButtons(candidate, logId),
      );
      if (ok) delivered.push("TELEGRAM");
    }

    if (channels.includes("PUSH")) {
      const ok = await deliverPush(subscriptions, candidate);
      if (ok) delivered.push("PUSH");
    }

    // GraCo has no address to send to: it comes for its notices within a couple of minutes.
    if (toTroko) delivered.push("TROKO");

    if (!delivered.length) {
      await prisma.notificationLog.delete({ where: { id: logId } }).catch(() => undefined);
      tick.errors += 1;
      continue;
    }

    await prisma.notificationLog.update({
      where: { id: logId },
      data: { channels: delivered.join(","), trokoPending: toTroko },
    });
    if (capped) sentToday += 1;
    tick.sent += 1;
  }
}

export async function runNotificationTick(now = new Date()): Promise<TickResult> {
  const tick: TickResult = {
    users: 0,
    usersWithoutChannel: 0,
    candidates: 0,
    sent: 0,
    skipped: 0,
    skippedBy: { alreadySent: 0, snoozed: 0, dailyCap: 0, quietHours: 0, concurrentTick: 0, noChannel: 0 },
    errors: 0,
  };
  const preferences = await prisma.notificationPreference.findMany();
  tick.users = preferences.length;

  for (const preference of preferences) {
    try {
      await runForUser(preference, now, tick);
    } catch (error) {
      tick.errors += 1;
      console.error(`notification tick failed for user ${preference.userId}`, error);
    }
  }
  return tick;
}
