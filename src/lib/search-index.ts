import { requireCurrentUser } from "@/lib/dal";
import { noteLines } from "@/lib/note-text";
import { getNotes } from "@/lib/personal-data";
import { prisma } from "@/lib/prisma";
import type { SearchItem } from "@/lib/search-logic";
import { addDays, dateKeyToDbDate, dbDateToDateKey, localDateKey, type DateKey } from "@/lib/task-time";

const PAST_DAYS = 60;
const NOTE_TITLE_LENGTH = 90;

const shortDate = (dateKey: DateKey) =>
  new Intl.DateTimeFormat("es", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(dateKeyToDbDate(dateKey));

function quickTaskPlace(task: { undated: boolean; startDate: Date; timezone: string }, now: Date) {
  if (task.undated) return { detail: "Tarea sin fecha", href: "/" };
  const dateKey = dbDateToDateKey(task.startDate);
  if (dateKey === localDateKey(now, task.timezone)) return { detail: "Tarea de hoy", href: "/" };
  return { detail: `Tarea, ${shortDate(dateKey)}`, href: `/calendar?month=${dateKey.slice(0, 7)}` };
}

/** All that can be found by name: what is active, plus the one-off tasks of the last weeks. */
export async function getSearchIndex(now = new Date()): Promise<SearchItem[]> {
  const user = await requireCurrentUser();
  const since = dateKeyToDbDate(addDays(now.toISOString().slice(0, 10), -PAST_DAYS));
  const [tasks, notes, payments] = await Promise.all([
    prisma.task.findMany({
      where: { userId: user.id, isActive: true, deletedAt: null, OR: [{ type: { not: "ONE_OFF" } }, { undated: true }, { startDate: { gte: since } }] },
      orderBy: { startDate: "desc" },
      select: {
        id: true, type: true, title: true, frequency: true, undated: true, startDate: true, timezone: true,
        subtasks: { select: { id: true, title: true }, orderBy: { position: "asc" } },
      },
    }),
    getNotes(),
    prisma.payment.findMany({ where: { userId: user.id, active: true }, orderBy: { title: "asc" }, select: { id: true, title: true, category: { select: { name: true } } } }),
  ]);

  return [
    ...tasks.flatMap((task): SearchItem[] => {
      const { id, title } = task;
      switch (task.type) {
        case "ONE_OFF": return [{ id, kind: "QUICK", title, ...quickTaskPlace(task, now) }];
        case "ROUTINE": return [{ id, kind: "ROUTINE", title, detail: task.frequency === "WEEKLY" ? "Meta de la semana" : "Rutina", href: "/daily" }];
        case "EVENT": return [{ id, kind: "EVENT", title, detail: "Evento", href: "/events" }];
        case "PROJECT": return [
          { id, kind: "PROJECT", title, detail: "Proyecto", href: `/projects/${id}` },
          ...task.subtasks.map((subtask): SearchItem => ({ id: subtask.id, kind: "SUBTASK", title: subtask.title, detail: `En ${title}`, href: `/projects/${id}` })),
        ];
      }
    }),
    ...notes.map((note): SearchItem => {
      const [first = "", ...rest] = noteLines(note.text).map((line) => line.text.trim()).filter(Boolean);
      return { id: note.id, kind: "NOTE", title: first.slice(0, NOTE_TITLE_LENGTH), detail: ["Nota", rest.join(", ")].filter(Boolean).join(": "), href: "/notas" };
    }),
    ...payments.map((payment): SearchItem => ({ id: payment.id, kind: "PAYMENT", title: payment.title, detail: `Pago, ${payment.category.name}`, href: "/pagos" })),
  ];
}
