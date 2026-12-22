import { withMcpAuth } from "better-auth/plugins";

import { auth } from "@/lib/auth";
import { isAllowedApplicationEmail } from "@/lib/allowlist";
import { handleMcpMessage } from "@/lib/mcp-server";
import { MCP_TOOLS } from "@/lib/mcp-tools";
import { prisma } from "@/lib/prisma";
import { runAsUser } from "@/lib/request-user";

export const dynamic = "force-dynamic";

const handler = withMcpAuth(auth, async (request, session) => {
  const userId = session.userId;
  const user = userId
    ? await prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true, email: true, image: true } })
    : null;
  if (!user || !isAllowedApplicationEmail(user.email)) {
    return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32001, message: "Forbidden" } }, { status: 403 });
  }

  let message: unknown;
  try {
    message = await request.json();
  } catch {
    return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, { status: 400 });
  }

  const reply = await runAsUser(user, () => handleMcpMessage(message, MCP_TOOLS));

  return reply ? Response.json(reply) : new Response(null, { status: 202 });
});

export const POST = handler;

// Stateless server: no SSE stream to open and no session to close.
export function GET() {
  return new Response(null, { status: 405, headers: { Allow: "POST" } });
}
export const DELETE = GET;
