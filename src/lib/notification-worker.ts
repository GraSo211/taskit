import { sendNotification, setVapidDetails } from "web-push";

import { prisma } from "@/lib/prisma";
import {
  collectNotificationCandidates,
  isQuietHours,
  notificationSlotKey,
  zonedTimeToUtc,
  type NotificationCandidate,
} from "@/lib/notification-logic";
import { toPreferences } from "@/lib/notification-preferences";
import { sendTelegramMessage } from "@/lib/telegram";
import {
  addDays,
  dateKeyToDbDate,
  dbDateToDateKey,
  getMondayWeekWindow,
  localDateKey,
} from "@/lib/task-time";

const LOOKBACK_DAYS = 14;
const LOG_LOOKBACK_MS = 2 * 24 * 60 * 60 * 1000;

export type TickResult = {
  users: number;
  candidates: number;
  sent: number;
  skipped: number;
  errors: number;
};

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
    },
  });
  if (!tasks.length) return;

  const [telegramLink, subscriptions] = await Promise.all([
    preference.telegramEnabled
      ? prisma.telegramLink.findUnique({ where: { userId: preference.userId }, select: { chatId: true } })
      : Promise.resolve(null),
    preference.pushEnabled
      ? prisma.pushSubscription.findMany({
          where: { userId: preference.userId },
          select: { endpoint: true, p256dh: true, auth: true },
        })
      : Promise.resolve([]),
  ]);
  const pushReady = subscriptions.length > 0 && configurePush();
  const channels: ("TELEGRAM" | "PUSH")[] = [];
  if (telegramLink) channels.push("TELEGRAM");
  if (pushReady) channels.push("PUSH");
  if (!channels.length) return;

  const taskIds = tasks.map((task) => task.id);
  const todayKey = localDateKey(now, preference.timezone);
  const lookbackKey = addDays(todayKey, -LOOKBACK_DAYS);

  const [completionRows, weeklyRows, logs] = await Promise.all([
    prisma.taskCompletion.findMany({
      where: { taskId: { in: taskIds }, date: { gte: dateKeyToDbDate(lookbackKey) } },
      select: { taskId: true, date: true, count: true },
    }),
    prisma.weeklyTaskProgress.findMany({
      where: { taskId: { in: taskIds }, weekStart: { gte: dateKeyToDbDate(getMondayWeekWindow(lookbackKey).start) } },
      select: { taskId: true, weekStart: true, achievedCount: true },
    }),
    prisma.notificationLog.findMany({
      where: { userId: preference.userId, sentAt: { gte: new Date(now.getTime() - LOG_LOOKBACK_MS) } },
      select: { id: true, type: true, taskId: true, slotKey: true, snoozedUntil: true, sentAt: true },
    }),
  ]);

  const preferences = toPreferences(preference);
  const candidates = collectNotificationCandidates({
    now,
    tasks,
    completions: completionRows.map((row) => ({
      taskId: row.taskId,
      dateKey: dbDateToDateKey(row.date),
      count: row.count,
    })),
    weeklyProgress: weeklyRows.map((row) => ({
      taskId: row.taskId,
      weekStart: dbDateToDateKey(row.weekStart),
      achievedCount: row.achievedCount,
    })),
    preferences,
  });
  tick.candidates += candidates.length;
  if (!candidates.length) return;

  const logsBySlot = new Map(
    logs.map((log) => [notificationSlotKey(log.type, log.taskId, log.slotKey), log]),
  );
  const dayStart = zonedTimeToUtc(todayKey, 0, preference.timezone);
  let sentToday = logs.filter((log) => log.sentAt >= dayStart).length;

  for (const candidate of candidates) {
    const key = notificationSlotKey(candidate.type, candidate.taskId, candidate.slotKey);
    const existing = logsBySlot.get(key);
    if (existing && (!existing.snoozedUntil || existing.snoozedUntil > now)) {
      tick.skipped += 1;
      continue;
    }
    if (sentToday >= preference.maxPerDay) {
      tick.skipped += 1;
      continue;
    }
    if (isQuietHours(now, candidate.timezone, preference.quietStart, preference.quietEnd)) {
      tick.skipped += 1;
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
    } catch {
      // Another tick created the same slot first.
      tick.skipped += 1;
      continue;
    }

    const delivered: string[] = [];

    if (channels.includes("TELEGRAM") && telegramLink) {
      const buttons = candidate.taskId
        ? [
            { text: "Hecho", callback_data: `done:${logId}` },
            { text: "Posponer 1h", callback_data: `snooze:${logId}` },
          ]
        : undefined;
      const ok = await sendTelegramMessage(
        telegramLink.chatId,
        `${candidate.title}\n${candidate.body}`,
        buttons,
      );
      if (ok) delivered.push("TELEGRAM");
    }

    if (channels.includes("PUSH")) {
      const ok = await deliverPush(subscriptions, candidate);
      if (ok) delivered.push("PUSH");
    }

    if (!delivered.length) {
      await prisma.notificationLog.delete({ where: { id: logId } }).catch(() => undefined);
      tick.errors += 1;
      continue;
    }

    await prisma.notificationLog.update({
      where: { id: logId },
      data: { channels: delivered.join(",") },
    });
    sentToday += 1;
    tick.sent += 1;
  }
}

export async function runNotificationTick(now = new Date()): Promise<TickResult> {
  const tick: TickResult = { users: 0, candidates: 0, sent: 0, skipped: 0, errors: 0 };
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
