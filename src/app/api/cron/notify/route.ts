import { NextResponse } from "next/server";

import { runNotificationTick } from "@/lib/notification-worker";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return (
    request.headers.get("authorization") === `Bearer ${secret}` ||
    request.headers.get("x-cron-secret") === secret
  );
}

async function handle(request: Request) {
  if (!process.env.CRON_SECRET) {
    return NextResponse.json({ error: "CRON_SECRET no configurado" }, { status: 503 });
  }
  if (!authorized(request)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const result = await runNotificationTick();
  // The user agent tells which scheduler is calling: there should be only one.
  const caller = request.headers.get("user-agent")?.slice(0, 120) ?? "unknown";
  console.info("notification tick", JSON.stringify({ caller, ...result }));
  return NextResponse.json(result);
}

export const GET = handle;
export const POST = handle;
