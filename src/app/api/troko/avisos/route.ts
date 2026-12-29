import { prisma } from "@/lib/prisma";
import { upcomingEvents } from "@/lib/google-calendar";
import { getUserTimezone } from "@/lib/mcp-tasks";
import { runAsUser } from "@/lib/request-user";
import { userForTroko } from "@/lib/troko-link";
import { getTrokoNext } from "@/lib/troko-next";

export const dynamic = "force-dynamic";

/** An older notice no longer matters: GraCe was off, or could not connect. */
const MAX_AGE_MS = 30 * 60 * 1000;
const MAX_NOTICES = 5;

/**
 * Notices waiting for GraCe. `?seen=id,id` confirms the ones from the last
 * answer, so a lost answer repeats them instead of losing them. `?today=1` adds
 * what the resting screen shows and the next events of Google Calendar.
 */
export async function GET(request: Request) {
  const now = new Date();
  const user = await userForTroko(request, now);
  if (!user) return Response.json({ linked: false }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const seen = (searchParams.get("seen") ?? "").split(",").filter(Boolean).slice(0, 20);
  if (seen.length) {
    await prisma.notificationLog.updateMany({ where: { userId: user.id, id: { in: seen } }, data: { trokoPending: false } });
  }
  const withToday = searchParams.get("today") === "1";
  const [notices, today, events] = await Promise.all([
    prisma.notificationLog.findMany({
      where: { userId: user.id, trokoPending: true, sentAt: { gte: new Date(now.getTime() - MAX_AGE_MS) } },
      orderBy: { sentAt: "asc" },
      take: MAX_NOTICES,
      select: { id: true, type: true, title: true, body: true },
    }),
    // The notices matter more: they go out even if this fails.
    withToday
      ? runAsUser(user, () => getTrokoNext(user.id, now)).catch((error) => {
          console.error("[troko] next task failed", error);
          return null;
        })
      : null,
    withToday
      ? getUserTimezone(user.id).then((timezone) => upcomingEvents(user.id, timezone, now)).catch((error) => {
          console.error("[troko] calendar failed", error);
          return null;
        })
      : null,
    prisma.trokoDevice.update({ where: { userId: user.id }, data: { lastSeenAt: now } }),
  ]);
  return Response.json({
    linked: true,
    ...(today && { today }),
    // Missing when there is no calendar or it failed, so GraCe keeps the ones it had.
    ...(events && { events }),
    // The title says it all, except in the digest, which lists the tasks in its body.
    notices: notices.map(({ id, type, title, body }) => ({ id, text: type === "OVERDUE_DIGEST" ? body : title })),
  });
}
