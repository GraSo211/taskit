import { revalidatePath } from "next/cache";
import { withMcpAuth } from "better-auth/plugins";

import { auth } from "@/lib/auth";
import { isAllowedApplicationEmail } from "@/lib/allowlist";
import { handleMcpMessage } from "@/lib/mcp-server";
import { completeAllToday, createTodayQuickTask, listTodayTasks, setTodayTaskDone } from "@/lib/mcp-tasks";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

function refreshViews() {
  revalidatePath("/daily");
  revalidatePath("/dashboard");
}

const handler = withMcpAuth(auth, async (request, session) => {
  const userId = session.userId;
  const user = userId ? await prisma.user.findUnique({ where: { id: userId }, select: { email: true } }) : null;
  if (!userId || !user || !isAllowedApplicationEmail(user.email)) {
    return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32001, message: "Forbidden" } }, { status: 403 });
  }

  let message: unknown;
  try {
    message = await request.json();
  } catch {
    return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, { status: 400 });
  }

  const reply = await handleMcpMessage(message, {
    listTodayTasks: () => listTodayTasks(userId),
    setTaskDone: async (taskId, done) => {
      const result = await setTodayTaskDone(userId, taskId, done);
      refreshViews();
      return result;
    },
    completeAllToday: async () => {
      const result = await completeAllToday(userId);
      refreshViews();
      return result;
    },
    createQuickTask: async (title, reminderTime) => {
      const result = await createTodayQuickTask(userId, { title, reminderTime });
      refreshViews();
      return result;
    },
  });

  return reply ? Response.json(reply) : new Response(null, { status: 202 });
});

export const POST = handler;

// Stateless server: no SSE stream to open and no session to close.
export function GET() {
  return new Response(null, { status: 405, headers: { Allow: "POST" } });
}
export const DELETE = GET;
