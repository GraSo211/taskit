// A small stateless MCP server (Streamable HTTP, JSON responses only).
// Each POST carries one JSON-RPC message; there are no sessions or SSE streams.

import { z } from "zod";

export const MCP_PROTOCOL_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"] as const;

export type ToolAnnotations = {
  readOnlyHint?: boolean;
  destructiveHint?: boolean;
  idempotentHint?: boolean;
};

export type McpTool = {
  name: string;
  title: string;
  description: string;
  annotations: ToolAnnotations;
  input: z.ZodObject;
  run: (args: Record<string, unknown>) => Promise<unknown>;
};

/** Ties the type of `run`'s arguments to the tool's input schema. */
export function defineTool<S extends z.ZodObject>(
  tool: Omit<McpTool, "input" | "run"> & { input: S; run: (args: z.output<S>) => Promise<unknown> },
): McpTool {
  return tool as unknown as McpTool;
}

const INSTRUCTIONS = [
  "Taskit: rutinas, tareas rápidas, proyectos con subtareas, eventos de varios días, pagos mensuales y avisos del usuario.",
  "Los ids salen de las herramientas de lectura (listar_* y ver_*): consultalas antes de editar, marcar o eliminar.",
  "Las fechas usan YYYY-MM-DD, los meses YYYY-MM y las horas HH:MM; sin fecha se usa el día actual del usuario.",
  "En las herramientas editar_* y configurar_notificaciones, los campos omitidos no cambian; null borra un campo opcional.",
  "Confirmá con el usuario antes de eliminar: las tareas rápidas y las subtareas no se pueden recuperar.",
].join(" ");

type JsonRpcRequest = { jsonrpc?: unknown; id?: unknown; method?: unknown; params?: unknown };
type JsonRpcResponse = { jsonrpc: "2.0"; id: string | number | null; result?: unknown; error?: { code: number; message: string } };

const ok = (id: JsonRpcResponse["id"], result: unknown): JsonRpcResponse => ({ jsonrpc: "2.0", id, result });
const fail = (id: JsonRpcResponse["id"], code: number, message: string): JsonRpcResponse => ({ jsonrpc: "2.0", id, error: { code, message } });

function toolResult(value: unknown) {
  return { content: [{ type: "text", text: JSON.stringify(value) }], structuredContent: { result: value }, isError: false };
}

function toolError(message: string) {
  return { content: [{ type: "text", text: message }], isError: true };
}

function describeTool({ name, title, description, annotations, input }: McpTool) {
  return { name, title, description, inputSchema: z.toJSONSchema(input, { io: "input" }), annotations };
}

function errorMessage(error: unknown) {
  if (error instanceof z.ZodError) return `Datos inválidos:\n${z.prettifyError(error)}`;
  // Prisma errors carry query internals that are no use to the agent.
  if (!(error instanceof Error) || error.name.startsWith("PrismaClient")) {
    console.error("[mcp] tool failed", error);
    return "Error inesperado";
  }
  return error.message;
}

/** Handles one JSON-RPC message. Returns null for notifications (no reply). */
export async function handleMcpMessage(message: unknown, tools: readonly McpTool[]): Promise<JsonRpcResponse | null> {
  if (!message || typeof message !== "object" || Array.isArray(message)) return fail(null, -32600, "Invalid Request");
  const request = message as JsonRpcRequest;
  const id = typeof request.id === "string" || typeof request.id === "number" ? request.id : null;
  const isNotification = !("id" in request);
  if (request.jsonrpc !== "2.0" || typeof request.method !== "string") return isNotification ? null : fail(id, -32600, "Invalid Request");
  const params = request.params && typeof request.params === "object" ? (request.params as Record<string, unknown>) : {};

  if (isNotification) return null;

  switch (request.method) {
    case "initialize": {
      const asked = params.protocolVersion;
      const protocolVersion = MCP_PROTOCOL_VERSIONS.find((version) => version === asked) ?? MCP_PROTOCOL_VERSIONS[0];
      return ok(id, {
        protocolVersion,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "taskit", title: "Taskit", version: "2.0.0" },
        instructions: INSTRUCTIONS,
      });
    }
    case "ping":
      return ok(id, {});
    case "tools/list":
      return ok(id, { tools: tools.map(describeTool) });
    case "tools/call": {
      const tool = tools.find(({ name }) => name === params.name);
      if (!tool) return fail(id, -32602, `Unknown tool: ${String(params.name)}`);
      try {
        return ok(id, toolResult(await tool.run(tool.input.parse(params.arguments ?? {}))));
      } catch (error) {
        return ok(id, toolError(errorMessage(error)));
      }
    }
    default:
      return fail(id, -32601, `Method not found: ${request.method}`);
  }
}
