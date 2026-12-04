import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { answerCallbackQuery, editTelegramMessage, sendTelegramMessage } from "@/lib/telegram";
import { dateKeyToDbDate, dbDateToDateKey, getMondayWeekWindow, localDateKey } from "@/lib/task-time";

export const dynamic = "force-dynamic";

type TelegramUpdate = {
  message?: { text?: string; chat: { id: number; username?: string } };
  callback_query?: {
    id: string;
    data?: string;
    message?: { message_id: number; text?: string; chat: { id: number } };
  };
};

function unauthorized() {
  return NextResponse.json({ ok: false }, { status: 401 });
}

async function handleStart(chatId: string, username: string | undefined, token: string | undefined) {
  if (!token) {
    await sendTelegramMessage(
      chatId,
      "Abre Taskit → Ajustes → Notificaciones y pulsa «Conectar Telegram» para vincular tu cuenta.",
    );
    return;
  }

  const linkToken = await prisma.telegramLinkToken.findUnique({ where: { token } });
  if (!linkToken || linkToken.expiresAt < new Date()) {
    await sendTelegramMessage(chatId, "Ese enlace ha caducado. Genera uno nuevo desde Ajustes.");
    return;
  }

  await prisma.$transaction([
    prisma.telegramLinkToken.delete({ where: { token } }),
    prisma.telegramLink.deleteMany({ where: { chatId } }),
    prisma.telegramLink.upsert({
      where: { userId: linkToken.userId },
      create: { userId: linkToken.userId, chatId, username: username ?? null },
      update: { chatId, username: username ?? null },
    }),
  ]);

  await sendTelegramMessage(chatId, "Listo. Ya recibirás aquí tus recordatorios de Taskit.");
}

async function markDone(logId: string): Promise<string | null> {
  const log = await prisma.notificationLog.findUnique({
    where: { id: logId },
    select: { userId: true, taskId: true },
  });
  if (!log || !log.taskId) return null;

  const task = await prisma.task.findUnique({ where: { id: log.taskId } });
  if (!task || task.userId !== log.userId) return null;

  const now = new Date();
  const todayKey = localDateKey(now, task.timezone);

  if (task.frequency === "DAILY") {
    await prisma.taskCompletion.upsert({
      where: { taskId_date: { taskId: task.id, date: dateKeyToDbDate(todayKey) } },
      create: { taskId: task.id, date: dateKeyToDbDate(todayKey), count: task.targetCount },
      update: { count: task.targetCount },
    });
  } else if (task.frequency === "WEEKLY") {
    const weekStart = getMondayWeekWindow(todayKey).start;
    const current = await prisma.weeklyTaskProgress.findUnique({
      where: { taskId_weekStart: { taskId: task.id, weekStart: dateKeyToDbDate(weekStart) } },
      select: { achievedCount: true },
    });
    const achieved = Math.min(task.targetCount, (current?.achievedCount ?? 0) + 1);
    await prisma.weeklyTaskProgress.upsert({
      where: { taskId_weekStart: { taskId: task.id, weekStart: dateKeyToDbDate(weekStart) } },
      create: { taskId: task.id, weekStart: dateKeyToDbDate(weekStart), achievedCount: achieved },
      update: { achievedCount: achieved },
    });
  } else if (task.type === "EVENT") {
    const date = dateKeyToDbDate(dbDateToDateKey(task.startDate));
    await prisma.eventDayMark.upsert({
      where: { taskId_date: { taskId: task.id, date } },
      create: { taskId: task.id, date, outcome: "COMPLETED" },
      update: { outcome: "COMPLETED" },
    });
  } else {
    const date = dateKeyToDbDate(dbDateToDateKey(task.startDate));
    await prisma.taskCompletion.upsert({
      where: { taskId_date: { taskId: task.id, date } },
      create: { taskId: task.id, date, count: 1 },
      update: { count: 1 },
    });
  }

  return task.title;
}

async function handleCallback(query: NonNullable<TelegramUpdate["callback_query"]>) {
  const chatId = String(query.message?.chat.id ?? "");
  const data = query.data ?? "";
  await answerCallbackQuery(query.id);

  const log = await prisma.notificationLog.findUnique({
    where: { id: data.slice(data.indexOf(":") + 1) },
    select: { id: true, userId: true, taskId: true, title: true },
  });
  if (!log || !chatId) {
    await answerCallbackQuery(query.id, "Este aviso ya no existe");
    return;
  }
  const link = await prisma.telegramLink.findUnique({ where: { userId: log.userId } });
  if (!link || link.chatId !== chatId) {
    await answerCallbackQuery(query.id, "Este aviso no pertenece a tu cuenta");
    return;
  }

  if (data.startsWith("done:")) {
    const title = await markDone(log.id);
    if (!title || !query.message) {
      await answerCallbackQuery(query.id, "No se pudo marcar como hecha");
      return;
    }
    await editTelegramMessage(chatId, query.message.message_id, `✅ Hecho: ${log.title}`);
    return;
  }

  if (data.startsWith("snooze:")) {
    await prisma.notificationLog.update({
      where: { id: log.id },
      data: { snoozedUntil: new Date(Date.now() + 60 * 60 * 1000) },
    });
    if (query.message) {
      const original = query.message.text ?? `${log.title}`;
      await editTelegramMessage(
        chatId,
        query.message.message_id,
        `${original}\n\n⏰ Pospuesta 1 hora.`,
      );
    }
    return;
  }

  await answerCallbackQuery(query.id, "Acción no reconocida");
}

export async function POST(request: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret || request.headers.get("x-telegram-bot-api-secret-token") !== secret) {
    return unauthorized();
  }

  let update: TelegramUpdate;
  try {
    update = (await request.json()) as TelegramUpdate;
  } catch {
    return NextResponse.json({ ok: true });
  }

  try {
    if (update.message?.text) {
      const match = /^\/start(?:\s+(\S+))?/.exec(update.message.text.trim());
      if (match) {
        await handleStart(String(update.message.chat.id), update.message.chat.username, match[1]);
      }
    }
    if (update.callback_query) await handleCallback(update.callback_query);
  } catch (error) {
    // Return 200 so Telegram does not retry forever, but keep the failure
    // visible in the platform logs.
    console.error("telegram webhook failed", error);
  }

  return NextResponse.json({ ok: true });
}
