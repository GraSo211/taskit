import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import { handleTelegramUpdate, type TelegramUpdate } from "@/lib/telegram-bot";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret || request.headers.get("x-telegram-bot-api-secret-token") !== secret) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  let update: TelegramUpdate;
  try {
    update = (await request.json()) as TelegramUpdate;
  } catch {
    return NextResponse.json({ ok: true });
  }

  try {
    await handleTelegramUpdate(update);
    revalidatePath("/");
    revalidatePath("/daily");
  } catch (error) {
    // Return 200 so Telegram does not retry forever, but keep the failure
    // visible in the platform logs.
    console.error("telegram webhook failed", error);
  }

  return NextResponse.json({ ok: true });
}
