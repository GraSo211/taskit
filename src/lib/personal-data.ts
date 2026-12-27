import { Prisma } from "@prisma/client";

import { requireCurrentUser } from "@/lib/dal";
import type { BoardNote, DayCheckin, FocusSessionItem, NoteColor } from "@/lib/personal-types";
import { NOTE_COLORS } from "@/lib/personal-types";
import { prisma } from "@/lib/prisma";
import { addDays, dateKeyToDbDate, dbDateToDateKey, type DateKey } from "@/lib/task-time";

/** Preview deployments never migrate the database, so a table may not be there yet. */
async function emptyWithoutTable<T>(rows: Promise<T[]>): Promise<T[]> {
  try { return await rows; }
  catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2021") return [];
    throw error;
  }
}

export const toBoardNote = (note: { id: string; text: string; color: string; pinned: boolean; createdAt: Date }): BoardNote => ({
  id: note.id, text: note.text, pinned: note.pinned, createdAt: note.createdAt.toISOString(),
  color: NOTE_COLORS.find((color): color is NoteColor => color === note.color) ?? "yellow",
});

export async function getNotes(): Promise<BoardNote[]> {
  const user = await requireCurrentUser();
  const notes = await emptyWithoutTable(prisma.note.findMany({
    where: { userId: user.id }, orderBy: [{ pinned: "desc" }, { createdAt: "desc" }],
  }));
  return notes.map(toBoardNote);
}

/** Sessions between two days, both included; the newest comes first. */
export async function getFocusSessions(from: DateKey, to: DateKey): Promise<FocusSessionItem[]> {
  const user = await requireCurrentUser();
  const rows = await emptyWithoutTable(prisma.focusSession.findMany({
    where: { userId: user.id, date: { gte: dateKeyToDbDate(from), lte: dateKeyToDbDate(to) } },
    orderBy: { startedAt: "desc" },
  }));
  return rows.map(({ id, taskId, title, minutes, date, startedAt }) => ({
    id, taskId, title, minutes, dateKey: dbDateToDateKey(date), startedAt: startedAt.toISOString(),
  }));
}

export async function getCheckins(from: DateKey, to: DateKey): Promise<DayCheckin[]> {
  const user = await requireCurrentUser();
  const rows = await emptyWithoutTable(prisma.dayCheckin.findMany({
    where: { userId: user.id, date: { gte: dateKeyToDbDate(from), lte: dateKeyToDbDate(to) } },
    orderBy: { date: "asc" },
  }));
  return rows.map(({ date, mood, energy, line }) => ({ dateKey: dbDateToDateKey(date), mood, energy, line }));
}

export type TodayExtras = { checkins: DayCheckin[]; focusSessions: FocusSessionItem[]; completions: number };

/** What Hoy shows besides tasks. The device knows its own day, so both edges get one of margin. */
export async function getTodayExtras(now = new Date()): Promise<TodayExtras> {
  const user = await requireCurrentUser();
  const today = now.toISOString().slice(0, 10);
  const [checkins, focusSessions, total] = await Promise.all([
    getCheckins(addDays(today, -8), addDays(today, 1)),
    getFocusSessions(addDays(today, -1), addDays(today, 1)),
    prisma.taskCompletion.count({ where: { task: { userId: user.id } } }),
  ]);
  return { checkins, focusSessions, completions: total };
}
