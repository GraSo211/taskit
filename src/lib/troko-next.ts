import { getDashboardData } from "@/lib/dal";
import { getUserTimezone } from "@/lib/mcp-tasks";
import { clockLabel, localMinutesOfDay } from "@/lib/notification-logic";
import { buildToday, nextUp } from "@/lib/today-logic";

export type TrokoNext = { pending: number; next: { title: string; time: string | null } | null };

/** What Troko's resting screen shows: the next thing with an hour or, without one, the first still pending. */
export async function getTrokoNext(userId: string, now = new Date()): Promise<TrokoNext> {
  const [data, timezone] = await Promise.all([getDashboardData(now), getUserTimezone(userId)]);
  const { day } = buildToday(data);
  const pending = day.filter((item) => !item.done);
  const item = nextUp(day, clockLabel(localMinutesOfDay(now, timezone))) ?? pending[0];
  return { pending: pending.length, next: item ? { title: item.title, time: item.time } : null };
}
