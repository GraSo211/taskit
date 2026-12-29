import { prisma } from "@/lib/prisma";
import { userForTroko } from "@/lib/troko-link";

export const dynamic = "force-dynamic";

/** An older notice no longer matters: Troko was off, or could not connect. */
const MAX_AGE_MS = 30 * 60 * 1000;
const MAX_NOTICES = 5;

/**
 * Notices waiting for Troko. `?seen=id,id` confirms the ones from the last
 * answer, so a lost answer repeats them instead of losing them.
 */
export async function GET(request: Request) {
  const now = new Date();
  const user = await userForTroko(request, now);
  if (!user) return Response.json({ linked: false }, { status: 401 });

  const seen = (new URL(request.url).searchParams.get("seen") ?? "").split(",").filter(Boolean).slice(0, 20);
  if (seen.length) {
    await prisma.notificationLog.updateMany({ where: { userId: user.id, id: { in: seen } }, data: { trokoPending: false } });
  }
  const [notices] = await Promise.all([
    prisma.notificationLog.findMany({
      where: { userId: user.id, trokoPending: true, sentAt: { gte: new Date(now.getTime() - MAX_AGE_MS) } },
      orderBy: { sentAt: "asc" },
      take: MAX_NOTICES,
      select: { id: true, type: true, title: true, body: true },
    }),
    prisma.trokoDevice.update({ where: { userId: user.id }, data: { lastSeenAt: now } }),
  ]);
  return Response.json({
    linked: true,
    // The title says it all, except in the digest, which lists the tasks in its body.
    notices: notices.map(({ id, type, title, body }) => ({ id, text: type === "OVERDUE_DIGEST" ? body : title })),
  });
}
