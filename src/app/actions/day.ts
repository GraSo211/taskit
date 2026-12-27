"use server";

import { revalidatePath } from "next/cache";
import type { z } from "zod";

import { getOwnedTask, requireCurrentUser } from "@/lib/dal";
import { checkinSchema, focusSessionSchema } from "@/lib/personal-validation";
import { prisma } from "@/lib/prisma";
import { dateKeyToDbDate, localDateKey } from "@/lib/task-time";

/** Saves a stretch of focus. Sending the same one again changes nothing. */
export async function saveFocusSession(input: z.input<typeof focusSessionSchema>): Promise<{ id: string }> {
  const { timezone, taskId, ...data } = focusSessionSchema.parse(input);
  const user = await requireCurrentUser();
  const startedAt = new Date(data.startedAt);
  // The task may have been deleted while the timer was running.
  const task = taskId ? await getOwnedTask(taskId, user.id) : null;
  await prisma.focusSession.createMany({
    data: [{ ...data, startedAt, taskId: task?.id ?? null, userId: user.id, date: dateKeyToDbDate(localDateKey(startedAt, timezone)) }],
    skipDuplicates: true,
  });
  for (const path of ["/", "/enfoque"]) revalidatePath(path);
  return { id: data.id };
}

/** Saves how a day felt; a field left out keeps what it had. */
export async function saveCheckin(input: z.input<typeof checkinSchema>): Promise<{ dateKey: string }> {
  const { dateKey, ...data } = checkinSchema.parse(input);
  const user = await requireCurrentUser();
  const date = dateKeyToDbDate(dateKey);
  await prisma.dayCheckin.upsert({
    where: { userId_date: { userId: user.id, date } },
    create: { userId: user.id, date, ...data },
    update: data,
  });
  revalidatePath("/");
  return { dateKey };
}
