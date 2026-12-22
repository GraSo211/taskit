"use server";

import { revalidatePath } from "next/cache";

import { getOwnedTask, requireCurrentUser } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { dateKeyToDbDate, localDateKey } from "@/lib/task-time";
import {
  createQuickTaskSchema,
  deleteQuickTaskSchema,
  quickTaskCompletionSchema,
  setQuickTaskCarryOverSchema,
  updateQuickTaskSchema,
} from "@/lib/task-validation";

async function assertOwnedQuickTask(taskId: string) {
  const user = await requireCurrentUser();
  const task = await getOwnedTask(taskId, user.id);
  if (task?.type !== "ONE_OFF") throw new Error("Quick task not found");
  return { user, task };
}

export async function createQuickTask(input: {
  title: string;
  reminderTime?: string | null;
  dateKey?: string;
  timezone?: string;
}): Promise<{ id: string }> {
  const user = await requireCurrentUser();
  const data = createQuickTaskSchema.parse(input);
  const task = await prisma.task.create({
    data: {
      userId: user.id,
      type: "ONE_OFF",
      frequency: null,
      targetCount: 1,
      scheduledWeekdays: [],
      title: data.title,
      description: null,
      reminderTime: data.reminderTime || null,
      timezone: data.timezone,
      startDate: dateKeyToDbDate(data.dateKey),
    },
  });
  revalidatePath("/");
  revalidatePath("/daily");
  return { id: task.id };
}

export async function updateQuickTask(input: {
  taskId: string;
  title: string;
  reminderTime?: string | null;
  dateKey?: string;
}): Promise<{ id: string }> {
  const data = updateQuickTaskSchema.parse(input);
  const { task } = await assertOwnedQuickTask(data.taskId);
  const fields = { title: data.title, reminderTime: data.reminderTime || null };
  if (data.dateKey === undefined) {
    await prisma.task.update({ where: { id: task.id }, data: fields });
  } else {
    if (data.dateKey < localDateKey(new Date(), task.timezone)) {
      throw new Error(`Quick task date ${data.dateKey} cannot be in the past`);
    }
    // A moved task is pending again, so an old completion must not hide it.
    await prisma.$transaction([
      prisma.taskCompletion.deleteMany({ where: { taskId: task.id } }),
      prisma.task.update({
        where: { id: task.id },
        data: { ...fields, startDate: dateKeyToDbDate(data.dateKey) },
      }),
    ]);
  }
  revalidatePath("/");
  revalidatePath("/daily");
  return { id: task.id };
}

export async function deleteQuickTask(input: { taskId: string }): Promise<{ id: string }> {
  const data = deleteQuickTaskSchema.parse(input);
  const { task } = await assertOwnedQuickTask(data.taskId);
  await prisma.task.delete({ where: { id: task.id } });
  revalidatePath("/");
  revalidatePath("/daily");
  return { id: task.id };
}

export async function setQuickTaskCompletion(input: {
  taskId: string;
  dateKey: string;
  completed: boolean;
}): Promise<{ completed: boolean }> {
  const data = quickTaskCompletionSchema.parse(input);
  const { task } = await assertOwnedQuickTask(data.taskId);
  if (data.dateKey > localDateKey(new Date(), task.timezone)) {
    throw new Error(`Quick task completion date ${data.dateKey} cannot be in the future`);
  }
  const date = dateKeyToDbDate(data.dateKey);
  if (data.completed) {
    await prisma.taskCompletion.upsert({
      where: { taskId_date: { taskId: task.id, date } },
      create: { taskId: task.id, date, count: 1 },
      update: { count: 1 },
    });
  } else {
    await prisma.taskCompletion.deleteMany({ where: { taskId: task.id, date } });
  }
  revalidatePath("/");
  revalidatePath("/daily");
  return { completed: data.completed };
}

export async function setQuickTaskCarryOver(input: { enabled: boolean }): Promise<{ enabled: boolean }> {
  const data = setQuickTaskCarryOverSchema.parse(input);
  const user = await requireCurrentUser();
  await prisma.user.update({
    where: { id: user.id },
    data: { quickTaskCarryOver: data.enabled },
  });
  revalidatePath("/");
  revalidatePath("/daily");
  return { enabled: data.enabled };
}
