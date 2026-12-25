import { dateKeyToDbDate, localDateKey, type DateKey } from "./task-time";

/** The stored shape of a new quick task, shared by the web, Telegram and the MCP tools. */
export function quickTaskRecord(
  userId: string,
  data: { title: string; reminderTime?: string | null; dateKey: DateKey | null; timezone: string },
  now = new Date(),
) {
  return {
    userId,
    type: "ONE_OFF" as const,
    frequency: null,
    targetCount: 1,
    scheduledWeekdays: [],
    title: data.title,
    description: null,
    reminderTime: data.reminderTime || null,
    timezone: data.timezone,
    startDate: dateKeyToDbDate(data.dateKey ?? localDateKey(now, data.timezone)),
    undated: data.dateKey === null,
  };
}
