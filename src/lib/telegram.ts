const TELEGRAM_API = "https://api.telegram.org";

export type TelegramButton = { text: string; callback_data: string };

function token(): string | null {
  const value = process.env.TELEGRAM_BOT_TOKEN;
  return value && !value.startsWith("replace-with-") ? value : null;
}

export function telegramConfigured(): boolean {
  return token() !== null;
}

export async function telegramApi<T = unknown>(
  method: string,
  payload: Record<string, unknown>,
): Promise<T | null> {
  const botToken = token();
  if (!botToken) return null;
  try {
    const response = await fetch(`${TELEGRAM_API}/bot${botToken}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      console.error(`telegram ${method} failed`, response.status, detail.slice(0, 300));
      return null;
    }
    const data = (await response.json()) as { ok?: boolean; result?: T };
    return data.ok ? (data.result ?? null) : null;
  } catch (error) {
    console.error(`telegram ${method} request failed`, error);
    return null;
  }
}

export async function sendTelegramMessage(
  chatId: string,
  text: string,
  rows?: TelegramButton[][],
): Promise<boolean> {
  const result = await telegramApi("sendMessage", {
    chat_id: chatId,
    text,
    disable_web_page_preview: true,
    ...(rows?.length ? { reply_markup: { inline_keyboard: rows } } : {}),
  });
  return result !== null;
}

export async function answerCallbackQuery(id: string, text?: string): Promise<void> {
  await telegramApi("answerCallbackQuery", { callback_query_id: id, ...(text ? { text } : {}) });
}

export async function editTelegramMessage(
  chatId: string,
  messageId: number,
  text: string,
  rows?: TelegramButton[][],
): Promise<void> {
  await telegramApi("editMessageText", {
    chat_id: chatId,
    message_id: messageId,
    text,
    disable_web_page_preview: true,
    ...(rows?.length ? { reply_markup: { inline_keyboard: rows } } : {}),
  });
}
