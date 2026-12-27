"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";

import { getOwnedTask, requireCurrentUser } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { dateKeyToDbDate, localDateKey } from "@/lib/task-time";
import { setTaskFocusSchema } from "@/lib/task-validation";
import { FOCUS_LIMIT } from "@/lib/today-logic";

/** Picks a task as one of today's three. A task without a day is planned for today on the way. */
export async function setTaskFocus(input: { taskId: string; focused: boolean }): Promise<{ id: string; focused: boolean }> {
  const { taskId, focused } = setTaskFocusSchema.parse(input);
  const user = await requireCurrentUser();
  const task = await getOwnedTask(taskId, user.id);
  if (!task || task.type === "PROJECT" || task.frequency === "WEEKLY") throw new Error("Task not found");

  if (!focused) {
    await prisma.task.update({ where: { id: task.id }, data: { focusDate: null } });
  } else {
    const today = dateKeyToDbDate(localDateKey(new Date(), task.timezone));
    // Serializable, so two quick taps cannot both take the last place.
    await prisma.$transaction(async (transaction) => {
      const taken = await transaction.task.count({
        where: { userId: user.id, isActive: true, deletedAt: null, focusDate: today, id: { not: task.id } },
      });
      if (taken >= FOCUS_LIMIT) throw new Error(`Only ${FOCUS_LIMIT} tasks can be picked for a day`);
      await transaction.task.update({
        where: { id: task.id },
        data: { focusDate: today, ...(task.undated ? { undated: false, startDate: today } : {}) },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }
  for (const path of ["/", "/daily", "/weekly", "/calendar"]) revalidatePath(path);
  return { id: task.id, focused };
}
