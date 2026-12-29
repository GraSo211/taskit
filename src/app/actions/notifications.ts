"use server";

import { randomBytes } from "node:crypto";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { requireCurrentUser } from "@/lib/dal";
import { removeCalendar, saveCalendar } from "@/lib/google-calendar";
import { normalizeTimezone } from "@/lib/task-time";
import { saveTrokoCode } from "@/lib/troko-link";

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora inválida");

const preferencesSchema = z.object({
  timezone: z.string().min(1),
  pushEnabled: z.boolean(),
  telegramEnabled: z.boolean(),
  types: z.object({
    dailyDue: z.boolean(),
    upcoming: z.boolean(),
    overdue: z.boolean(),
    weekly: z.boolean(),
    inactivity: z.boolean(),
    payments: z.boolean(),
    weeklySummary: z.boolean(),
  }),
  leadMinutes: z.number().int().min(15).max(10080),
  quietStart: clock,
  quietEnd: clock,
  maxPerDay: z.number().int().min(1).max(20),
  inactivityDays: z.number().int().min(2).max(14),
});

export async function saveNotificationPreferences(input: unknown) {
  const data = preferencesSchema.parse(input);
  const timezone = normalizeTimezone(data.timezone);
  const user = await requireCurrentUser();

  const values = {
    timezone,
    pushEnabled: data.pushEnabled,
    telegramEnabled: data.telegramEnabled,
    dailyDue: data.types.dailyDue,
    upcoming: data.types.upcoming,
    overdue: data.types.overdue,
    weekly: data.types.weekly,
    inactivity: data.types.inactivity,
    payments: data.types.payments,
    weeklySummary: data.types.weeklySummary,
    leadMinutes: data.leadMinutes,
    quietStart: data.quietStart,
    quietEnd: data.quietEnd,
    maxPerDay: data.maxPerDay,
    inactivityDays: data.inactivityDays,
  };

  await prisma.notificationPreference.upsert({
    where: { userId: user.id },
    create: { userId: user.id, ...values },
    update: values,
  });

  return { ok: true as const };
}

export async function createTelegramLink() {
  const username = process.env.TELEGRAM_BOT_USERNAME;
  if (!username) throw new Error("Telegram no está configurado");

  const user = await requireCurrentUser();
  const token = randomBytes(24).toString("base64url");
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

  await prisma.$transaction([
    prisma.telegramLinkToken.deleteMany({ where: { userId: user.id } }),
    prisma.telegramLinkToken.create({ data: { token, userId: user.id, expiresAt } }),
  ]);

  return { url: `https://t.me/${username}?start=${token}`, expiresAt: expiresAt.toISOString() };
}

export async function unlinkTelegram() {
  const user = await requireCurrentUser();
  await prisma.telegramLink.deleteMany({ where: { userId: user.id } });
  return { ok: true as const };
}

export async function linkTroko(input: unknown) {
  const { code } = z.object({ code: z.string().max(40) }).parse(input);
  const user = await requireCurrentUser();
  return saveTrokoCode(user.id, code);
}

export async function unlinkTroko() {
  const user = await requireCurrentUser();
  await prisma.$transaction([
    prisma.trokoDevice.deleteMany({ where: { userId: user.id } }),
    prisma.notificationLog.updateMany({ where: { userId: user.id, trokoPending: true }, data: { trokoPending: false } }),
  ]);
  return { ok: true as const };
}

export async function linkCalendar(input: unknown) {
  const { url } = z.object({ url: z.string().max(1000) }).parse(input);
  const user = await requireCurrentUser();
  return saveCalendar(user.id, url);
}

export async function unlinkCalendar() {
  const user = await requireCurrentUser();
  await removeCalendar(user.id);
  return { ok: true as const };
}

const pushSubscriptionSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({ p256dh: z.string().min(1), auth: z.string().min(1) }),
});

export async function savePushSubscription(input: unknown) {
  const data = pushSubscriptionSchema.parse(input);
  const user = await requireCurrentUser();

  await prisma.pushSubscription.upsert({
    where: { endpoint: data.endpoint },
    create: {
      userId: user.id,
      endpoint: data.endpoint,
      p256dh: data.keys.p256dh,
      auth: data.keys.auth,
    },
    update: { userId: user.id, p256dh: data.keys.p256dh, auth: data.keys.auth },
  });

  return { ok: true as const };
}

export async function removePushSubscription(input: unknown) {
  const { endpoint } = pushSubscriptionSchema.pick({ endpoint: true }).parse(input);
  const user = await requireCurrentUser();
  await prisma.pushSubscription.deleteMany({ where: { userId: user.id, endpoint } });
  return { ok: true as const };
}

export async function removePushSubscriptions() {
  const user = await requireCurrentUser();
  await prisma.pushSubscription.deleteMany({ where: { userId: user.id } });
  return { ok: true as const };
}
