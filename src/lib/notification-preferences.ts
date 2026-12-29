import { redirect } from "next/navigation";

import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/dal";
import { hasCalendar } from "@/lib/google-calendar";
import { getTrokoStatus, type TrokoStatus } from "@/lib/troko-link";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  type NotificationPreferences,
} from "@/lib/notification-logic";

export type NotificationSettingsView = {
  timezone: string;
  leadMinutes: number;
  quietStart: string;
  quietEnd: string;
  maxPerDay: number;
  inactivityDays: number;
  pushEnabled: boolean;
  telegramEnabled: boolean;
  types: {
    dailyDue: boolean;
    upcoming: boolean;
    overdue: boolean;
    weekly: boolean;
    inactivity: boolean;
    payments: boolean;
    weeklySummary: boolean;
  };
  telegramLinked: boolean;
  /** "waiting": the code was typed here and Troko has not claimed it yet. */
  troko: TrokoStatus;
  calendarLinked: boolean;
  pushSubscriptions: number;
  vapidPublicKey: string | null;
  history: {
    id: string;
    type: string;
    title: string;
    body: string;
    channels: string;
    sentAt: string;
  }[];
};

type PreferenceRow = {
  timezone: string;
  pushEnabled: boolean;
  telegramEnabled: boolean;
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

export function toPreferences(row: PreferenceRow): NotificationPreferences {
  return {
    timezone: row.timezone,
    dailyDue: row.dailyDue,
    upcoming: row.upcoming,
    overdue: row.overdue,
    weekly: row.weekly,
    inactivity: row.inactivity,
    payments: row.payments,
    weeklySummary: row.weeklySummary,
    leadMinutes: row.leadMinutes,
    quietStart: row.quietStart,
    quietEnd: row.quietEnd,
    maxPerDay: row.maxPerDay,
    inactivityDays: row.inactivityDays,
  };
}

/**
 * Reading the settings also creates the preference row: a user who has opened
 * this page has opted into the defaults, and the worker only notifies users
 * that have a row.
 */
export async function getNotificationSettings(): Promise<NotificationSettingsView> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");

  const existing = await prisma.notificationPreference.findUnique({
    where: { userId: user.id },
  });
  let preference = existing;
  if (!preference) {
    // Start in the timezone of the user's most recently touched task instead of
    // a UTC default that would delay every reminder.
    const lastTask = await prisma.task.findFirst({
      where: { userId: user.id },
      orderBy: { updatedAt: "desc" },
      select: { timezone: true },
    });
    // Two tabs may open the page for the first time at once: the second keeps the row of the first.
    preference = await prisma.notificationPreference.upsert({
      where: { userId: user.id },
      create: { userId: user.id, timezone: lastTask?.timezone ?? "UTC" },
      update: {},
    });
  }

  const [telegramLink, pushSubscriptions, history, troko, calendarLinked] = await Promise.all([
    prisma.telegramLink.findUnique({ where: { userId: user.id } }),
    prisma.pushSubscription.count({ where: { userId: user.id } }),
    prisma.notificationLog.findMany({
      where: { userId: user.id },
      orderBy: { sentAt: "desc" },
      take: 10,
      select: { id: true, type: true, title: true, body: true, channels: true, sentAt: true },
    }),
    getTrokoStatus(user.id),
    hasCalendar(user.id),
  ]);

  return {
    ...toPreferences(preference),
    pushEnabled: preference.pushEnabled,
    telegramEnabled: preference.telegramEnabled,
    types: {
      dailyDue: preference.dailyDue,
      upcoming: preference.upcoming,
      overdue: preference.overdue,
      weekly: preference.weekly,
      inactivity: preference.inactivity,
      payments: preference.payments,
      weeklySummary: preference.weeklySummary,
    },
    telegramLinked: Boolean(telegramLink),
    troko,
    calendarLinked,
    pushSubscriptions,
    vapidPublicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? null,
    history: history.map((entry) => ({
      id: entry.id,
      type: entry.type,
      title: entry.title,
      body: entry.body,
      channels: entry.channels,
      sentAt: entry.sentAt.toISOString(),
    })),
  };
}

export { DEFAULT_NOTIFICATION_PREFERENCES };
