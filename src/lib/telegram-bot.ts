import { setEventDayOutcome } from "@/app/actions/events";
import { setPaymentMonth } from "@/app/actions/payments";
import { deleteQuickTask, setQuickTaskCompletion } from "@/app/actions/quick-tasks";
import { setDailyCompletionCount, setWeeklyCompletionCount } from "@/app/actions/tasks";
import { getDashboardData } from "@/lib/dal";
import { createQuickTaskFor, getUserTimezone } from "@/lib/mcp-tasks";
import { paymentNoticeMonth } from "@/lib/notification-digests";
import { clockLabel, localMinutesOfDay } from "@/lib/notification-logic";
import { formatARS } from "@/lib/payment-logic";
import { prisma } from "@/lib/prisma";
import { parseQuickCapture } from "@/lib/quick-capture";
import { runAsUser, type RequestUser } from "@/lib/request-user";
import { addDays, dateKeyToDbDate, dbDateToDateKey, getMondayWeekWindow, localDateKey, type DateKey } from "@/lib/task-time";
import { answerCallbackQuery, editTelegramMessage, sendTelegramMessage, type TelegramButton } from "@/lib/telegram";
import { buildToday, type TodayItem } from "@/lib/today-logic";

export type TelegramUpdate = {
  message?: { text?: string; chat: { id: number; username?: string } };
  callback_query?: {
    id: string;
    data?: string;
    message?: {
      message_id: number;
      text?: string;
      chat: { id: number };
      reply_markup?: { inline_keyboard: TelegramButton[][] };
    };
  };
};

type Callback = NonNullable<TelegramUpdate["callback_query"]>;
type CallbackMessage = NonNullable<Callback["message"]>;

const HELP = [
  "Escríbeme lo que tengas que hacer y lo anoto:",
  "«Comprar pan»",
  "«Llamar al dentista mañana 10:30»",
  "«Entregar informe el viernes a las 18»",
  "",
  "/hoy: tu lista de hoy",
].join("\n");
const LINK_FIRST = "Abre Taskit → Ajustes → Notificaciones y pulsa «Conectar Telegram» para vincular tu cuenta.";
const MAX_TITLE = 120;
const MAX_LIST_BUTTONS = 20;

/** The chat id is the credential: only a chat linked from the settings page acts as its user. */
async function userForChat(chatId: string): Promise<RequestUser | null> {
  const link = await prisma.telegramLink.findUnique({
    where: { chatId },
    select: { user: { select: { id: true, name: true, email: true, image: true } } },
  });
  return link?.user ?? null;
}

async function linkChat(chatId: string, username: string | undefined, token: string | undefined) {
  if (!token) {
    await sendTelegramMessage(chatId, (await userForChat(chatId)) ? HELP : LINK_FIRST);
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

  await sendTelegramMessage(chatId, `Listo. Ya recibirás aquí tus recordatorios de Taskit.\n\n${HELP}`);
}

function dayLabel(dateKey: DateKey, todayKey: DateKey): string {
  if (dateKey === todayKey) return "Hoy";
  if (dateKey === addDays(todayKey, 1)) return "Mañana";
  const label = new Intl.DateTimeFormat("es", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })
    .format(dateKeyToDbDate(dateKey));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

async function capture(chatId: string, user: RequestUser, text: string, now: Date) {
  const timezone = await getUserTimezone(user.id);
  const todayKey = localDateKey(now, timezone);
  const { title, dateKey, reminderTime } = parseQuickCapture(text, todayKey, clockLabel(localMinutesOfDay(now, timezone)));
  if (title.length > MAX_TITLE) {
    await sendTelegramMessage(chatId, `Es demasiado largo para una tarea: el máximo son ${MAX_TITLE} caracteres. No lo he anotado.`);
    return;
  }
  const task = await createQuickTaskFor(user.id, { title, reminderTime, dateKey }, now);
  await sendTelegramMessage(
    chatId,
    `Anotada: ${title}\n${dayLabel(dateKey, todayKey)}${reminderTime ? `, ${reminderTime}` : ""}`,
    [[{ text: "Deshacer", callback_data: `undo:${task.id}` }]],
  );
}

async function loadToday(now: Date) {
  const data = await getDashboardData(now);
  const { day, week } = buildToday(data);
  return { day, week, payments: data.payments };
}

async function renderToday(user: RequestUser, now: Date): Promise<{ text: string; rows: TelegramButton[][] }> {
  const todayKey = localDateKey(now, await getUserTimezone(user.id));
  const { day, week, payments } = await loadToday(now);
  const line = (item: TodayItem) =>
    `${item.done ? "✅" : "▫️"} ${item.time ? `${item.time} ` : ""}${item.title}${item.target > 1 ? ` (${item.count}/${item.target})` : ""}`;

  const text = [
    day.length ? `Hoy: ${day.filter((item) => item.done).length} de ${day.length} hechas` : "No tienes nada para hoy.",
    ...day.map(line),
    ...(week.length ? ["", "Esta semana", ...week.map(line)] : []),
    ...(payments.pendingCount ? ["", `Pagos pendientes este mes: ${payments.pendingCount} (${formatARS(payments.pendingTotal)})`] : []),
  ].join("\n");
  const rows = [...day, ...week]
    .filter((item) => !item.done)
    .slice(0, MAX_LIST_BUTTONS)
    .map((item) => [{ text: `✓ ${item.title}`.slice(0, 60), callback_data: `tick:${item.kind}:${todayKey}:${item.id}` }]);
  // Telegram rejects messages over 4096 characters.
  return { text: text.length > 4000 ? `${text.slice(0, 4000)}…` : text, rows };
}

async function tickItem(item: TodayItem) {
  const count = item.count + 1;
  if (item.kind === "QUICK") {
    await setQuickTaskCompletion({ taskId: item.id, dateKey: item.quickTask.dateKey, completed: true });
  } else if (item.kind === "DAILY") {
    await setDailyCompletionCount({ taskId: item.id, dateKey: item.task.todayKey, count });
  } else if (item.kind === "WEEKLY") {
    await setWeeklyCompletionCount({ taskId: item.id, weekStart: item.task.selectedWeekStart, count });
  } else {
    await setEventDayOutcome({ taskId: item.id, dateKey: item.dateKey, outcome: "COMPLETED" });
  }
}

async function handleTick(user: RequestUser, chatId: string, message: CallbackMessage, args: string[], now: Date) {
  const [kind, dateKey, taskId] = args;
  const todayKey = localDateKey(now, await getUserTimezone(user.id));
  let answer: string | undefined;
  if (dateKey !== todayKey) {
    answer = "Esa lista era de otro día. Aquí tienes la de hoy.";
  } else {
    const { day, week } = await loadToday(now);
    const item = [...day, ...week].find((entry) => entry.kind === kind && entry.id === taskId);
    if (!item) answer = "Esa tarea ya no está en la lista";
    else if (!item.done) await tickItem(item);
  }
  const { text, rows } = await renderToday(user, now);
  await editTelegramMessage(chatId, message.message_id, text, rows);
  return answer;
}

/** Marks the task behind a notice as done. Returns false when it no longer exists. */
async function markNoticeDone(log: { userId: string; type: string; taskId: string; slotKey: string }, now: Date): Promise<boolean> {
  const task = await prisma.task.findFirst({ where: { id: log.taskId, userId: log.userId, deletedAt: null } });
  if (!task) return false;
  const todayKey = localDateKey(now, task.timezone);
  // Count it for the day the notice was about, even when the button is pressed
  // past midnight. The other types do not carry a plain date in their key.
  const noticeKey = log.type === "DAILY_DUE" || log.type === "WEEKLY" ? log.slotKey : todayKey;

  if (task.type === "EVENT") {
    await setEventDayOutcome({ taskId: task.id, dateKey: log.slotKey, outcome: "COMPLETED" });
  } else if (task.frequency === "WEEKLY") {
    const weekStart = getMondayWeekWindow(noticeKey).start;
    const current = await prisma.weeklyTaskProgress.findUnique({
      where: { taskId_weekStart: { taskId: task.id, weekStart: dateKeyToDbDate(weekStart) } },
      select: { achievedCount: true },
    });
    const achieved = current?.achievedCount ?? 0;
    if (achieved < task.targetCount) await setWeeklyCompletionCount({ taskId: task.id, weekStart, count: achieved + 1 });
  } else {
    // A one-off task carried over from another day is done today; one announced
    // ahead of time is done on its own day.
    const startKey = dbDateToDateKey(task.startDate);
    const date = dateKeyToDbDate(task.type === "ONE_OFF" && startKey > todayKey ? startKey : noticeKey);
    const count = task.frequency === "DAILY" ? task.targetCount : 1;
    await prisma.taskCompletion.upsert({
      where: { taskId_date: { taskId: task.id, date } },
      create: { taskId: task.id, date, count },
      update: { count },
    });
  }
  return true;
}

async function handleNotice(
  user: RequestUser,
  chatId: string,
  message: CallbackMessage,
  action: string,
  [logId, paymentId]: string[],
  now: Date,
): Promise<string | undefined> {
  const log = await prisma.notificationLog.findFirst({
    where: { id: logId, userId: user.id },
    select: { id: true, userId: true, type: true, taskId: true, slotKey: true, title: true },
  });
  if (!log) return "Este aviso ya no existe";
  const text = message.text ?? log.title;

  if (action === "snooze") {
    await prisma.notificationLog.update({
      where: { id: log.id },
      data: { snoozedUntil: new Date(now.getTime() + 60 * 60 * 1000) },
    });
    await editTelegramMessage(chatId, message.message_id, `${text}\n\n⏰ Pospuesta 1 hora.`);
    return undefined;
  }

  if (action === "pay") {
    if (log.type !== "PAYMENT_DUE") return "Acción no reconocida";
    const payment = await prisma.payment.findFirst({ where: { id: paymentId, userId: user.id }, select: { title: true } });
    if (!payment) return "Ese pago ya no existe";
    await setPaymentMonth({ paymentId, monthKey: paymentNoticeMonth(log.slotKey), paid: true });
    // Keep the buttons of the payments still open, and drop "Posponer" with the last one.
    const rows = (message.reply_markup?.inline_keyboard ?? [])
      .filter((row) => row[0]?.callback_data !== `pay:${logId}:${paymentId}`);
    const open = rows.some((row) => row[0]?.callback_data?.startsWith("pay:"));
    await editTelegramMessage(chatId, message.message_id, `${text}\n✅ Pagado: ${payment.title}`, open ? rows : undefined);
    return "Pago registrado";
  }

  if (!log.taskId || !(await markNoticeDone(log, now))) return "No se pudo marcar como hecha";
  await editTelegramMessage(chatId, message.message_id, `✅ Hecho: ${log.title}`);
  return undefined;
}

async function handleCallback(query: Callback, now: Date) {
  let answer: string | undefined = "Acción no reconocida";
  try {
    const { message } = query;
    const user = message ? await userForChat(String(message.chat.id)) : null;
    if (!message || !user) {
      answer = "Este chat no está vinculado a tu cuenta";
      return;
    }
    const chatId = String(message.chat.id);
    const [action, ...args] = (query.data ?? "").split(":");
    if (action === "done" || action === "snooze" || action === "pay") {
      answer = await runAsUser(user, () => handleNotice(user, chatId, message, action, args, now));
    } else if (action === "tick") {
      answer = await runAsUser(user, () => handleTick(user, chatId, message, args, now));
    } else if (action === "undo") {
      await runAsUser(user, () => deleteQuickTask({ taskId: args[0] }));
      await editTelegramMessage(chatId, message.message_id, "Descartada. No he guardado la tarea.");
      answer = undefined;
    }
  } catch (error) {
    console.error("telegram callback failed", error);
    answer = "No se pudo completar la acción";
  } finally {
    // Telegram accepts a single answer per press, so it goes last, with the outcome.
    await answerCallbackQuery(query.id, answer);
  }
}

async function handleMessage(message: NonNullable<TelegramUpdate["message"]>, now: Date) {
  const chatId = String(message.chat.id);
  const text = message.text?.trim() ?? "";
  const command = /^\/([a-z]+)(?:@\w+)?(?:\s+(\S+))?/i.exec(text);
  const name = command?.[1].toLowerCase();
  if (name === "start") {
    await linkChat(chatId, message.chat.username, command?.[2]);
    return;
  }

  const user = await userForChat(chatId);
  if (!user) {
    await sendTelegramMessage(chatId, LINK_FIRST);
    return;
  }
  if (!text) {
    await sendTelegramMessage(chatId, "Por ahora solo entiendo mensajes de texto.");
    return;
  }
  try {
    if (name === "hoy") {
      const { text: list, rows } = await runAsUser(user, () => renderToday(user, now));
      await sendTelegramMessage(chatId, list, rows);
    } else if (command) {
      await sendTelegramMessage(chatId, HELP);
    } else {
      await capture(chatId, user, text, now);
    }
  } catch (error) {
    console.error("telegram message failed", error);
    await sendTelegramMessage(chatId, "Algo ha fallado y no he podido hacerlo. Inténtalo de nuevo.");
  }
}

export async function handleTelegramUpdate(update: TelegramUpdate, now = new Date()): Promise<void> {
  if (update.message) await handleMessage(update.message, now);
  if (update.callback_query) await handleCallback(update.callback_query, now);
}
