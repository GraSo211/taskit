"use server";

import { revalidatePath } from "next/cache";
import type { z } from "zod";

import { requireCurrentUser } from "@/lib/dal";
import { toBoardNote } from "@/lib/personal-data";
import type { BoardNote } from "@/lib/personal-types";
import { createNoteSchema, noteIdSchema, noteToTaskSchema, updateNoteSchema } from "@/lib/personal-validation";
import { prisma } from "@/lib/prisma";
import { quickTaskRecord } from "@/lib/quick-task-record";

async function ownedNote(noteId: string) {
  const user = await requireCurrentUser();
  const note = await prisma.note.findFirst({ where: { id: noteId, userId: user.id } });
  if (!note) throw new Error("Note not found");
  return { user, note };
}

export async function createNote(input: z.input<typeof createNoteSchema>): Promise<BoardNote> {
  const data = createNoteSchema.parse(input);
  const user = await requireCurrentUser();
  const note = await prisma.note.create({ data: { ...data, userId: user.id } });
  revalidatePath("/notas");
  return toBoardNote(note);
}

export async function updateNote(input: z.input<typeof updateNoteSchema>): Promise<BoardNote> {
  const { noteId, ...data } = updateNoteSchema.parse(input);
  await ownedNote(noteId);
  const note = await prisma.note.update({ where: { id: noteId }, data });
  revalidatePath("/notas");
  return toBoardNote(note);
}

export async function deleteNote(input: { noteId: string }): Promise<{ id: string }> {
  const { noteId } = noteIdSchema.parse(input);
  await ownedNote(noteId);
  await prisma.note.delete({ where: { id: noteId } });
  revalidatePath("/notas");
  return { id: noteId };
}

/** Turns a note into a task without a day. Titles are short, so the note stays when it does not fit. */
export async function noteToTask(input: { noteId: string; timezone: string }): Promise<{ id: string }> {
  const { noteId, timezone } = noteToTaskSchema.parse(input);
  const { user, note } = await ownedNote(noteId);
  const title = note.text.replace(/\s+/g, " ").trim();
  if (title.length > 120) throw new Error("The note is too long for a task");
  const [task] = await prisma.$transaction([
    prisma.task.create({ data: quickTaskRecord(user.id, { title, timezone, dateKey: null, reminderTime: null }) }),
    prisma.note.delete({ where: { id: noteId } }),
  ]);
  for (const path of ["/notas", "/", "/weekly"]) revalidatePath(path);
  return { id: task.id };
}
