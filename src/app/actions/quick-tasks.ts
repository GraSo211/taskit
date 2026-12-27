"use server";

import { revalidatePath } from "next/cache";
import type { z } from "zod";

import { getOwnedTask, requireCurrentUser } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { quickTaskRecord } from "@/lib/quick-task-record";
import { dateKeyToDbDate, localDateKey } from "@/lib/task-time";
import {
  captureSchema,
  createQuickTaskSchema,
  deleteQuickTaskSchema,
  quickTaskCompletionSchema,
  setQuickTaskCarryOverSchema,
  updateQuickTaskSchema,
} from "@/lib/task-validation";

function revalidateQuickTaskViews() {
  for (const path of ["/", "/daily", "/weekly", "/calendar"]) revalidatePath(path);
}

async function assertOwnedQuickTask(taskId: string) {
  const user = await requireCurrentUser();
  const task = await getOwnedTask(taskId, user.id);
  if (task?.type !== "ONE_OFF") throw new Error("Quick task not found");
  return { user, task };
}

export async function createQuickTask(input: {
  title: string;
  reminderTime?: string | null;
  dateKey?: string | null;
  timezone?: string;
}): Promise<{ id: string }> {
  const user = await requireCurrentUser();
  const data = createQuickTaskSchema.parse(input);
  const task = await prisma.task.create({ data: quickTaskRecord(user.id, data) });
  revalidateQuickTaskViews();
  return { id: task.id };
}

/** Saves several captured lines at once: either all of them or none, so a retry never duplicates. */
export async function createCaptured(input: z.input<typeof captureSchema>): Promise<{ created: number }> {
  const user = await requireCurrentUser();
  const { items, timezone } = captureSchema.parse(input);
  const today = dateKeyToDbDate(localDateKey(new Date(), timezone));
  const result = await prisma.task.createMany({
    data: items.map((item) => item.kind === "TASK"
      ? quickTaskRecord(user.id, { ...item, timezone })
      : {
          userId: user.id,
          type: "ROUTINE" as const,
          frequency: "DAILY" as const,
          targetCount: 1,
          scheduledWeekdays: item.weekdays,
          title: item.title,
          reminderTime: item.reminderTime || null,
          timezone,
          startDate: today,
        }),
  });
  revalidateQuickTaskViews();
  return { created: result.count };
}

export async function updateQuickTask(input: {
  taskId: string;
  title: string;
  reminderTime?: string | null;
  dateKey?: string | null;
}): Promise<{ id: string }> {
  const data = updateQuickTaskSchema.parse(input);
  const { task } = await assertOwnedQuickTask(data.taskId);
  const fields = { title: data.title, reminderTime: data.reminderTime || null };
  const undated = data.dateKey === undefined ? task.undated : data.dateKey === null;
  if (undated && fields.reminderTime) throw new Error("A task without a day cannot have a time");
  if (data.dateKey === undefined) {
    await prisma.task.update({ where: { id: task.id }, data: fields });
  } else {
    if (data.dateKey !== null && data.dateKey < localDateKey(new Date(), task.timezone)) {
      throw new Error(`Quick task date ${data.dateKey} cannot be in the past`);
    }
    // A moved task is pending again, so an old completion must not hide it.
    await prisma.$transaction([
      prisma.taskCompletion.deleteMany({ where: { taskId: task.id } }),
      prisma.task.update({
        where: { id: task.id },
        data: {
          ...fields,
          undated: data.dateKey === null,
          focusDate: null,
          ...(data.dateKey === null ? {} : { startDate: dateKeyToDbDate(data.dateKey) }),
        },
      }),
    ]);
  }
  revalidateQuickTaskViews();
  return { id: task.id };
}

export async function deleteQuickTask(input: { taskId: string }): Promise<{ id: string }> {
  const data = deleteQuickTaskSchema.parse(input);
  const { task } = await assertOwnedQuickTask(data.taskId);
  await prisma.task.delete({ where: { id: task.id } });
  revalidateQuickTaskViews();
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
  revalidateQuickTaskViews();
  return { completed: data.completed };
}

export async function setQuickTaskCarryOver(input: { enabled: boolean }): Promise<{ enabled: boolean }> {
  const data = setQuickTaskCarryOverSchema.parse(input);
  const user = await requireCurrentUser();
  await prisma.user.update({
    where: { id: user.id },
    data: { quickTaskCarryOver: data.enabled },
  });
  revalidateQuickTaskViews();
  return { enabled: data.enabled };
}
