import { runAsUser } from "@/lib/request-user";
import { runTrokoCommand } from "@/lib/troko-commands";
import { userForTroko } from "@/lib/troko-link";

export const dynamic = "force-dynamic";

/** Voice commands from Troko. Answers { ok, text }, with the text ready to be said. */
export async function POST(request: Request) {
  const user = await userForTroko(request);
  if (!user) return Response.json({ ok: false, text: "Troko no está vinculado" }, { status: 401 });

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return Response.json({ ok: false, text: "Pedido inválido" }, { status: 400 });
  }
  return Response.json(await runAsUser(user, () => runTrokoCommand(input)));
}
