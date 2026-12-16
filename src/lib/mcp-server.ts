// A small stateless MCP server (Streamable HTTP, JSON responses only).
// Each POST carries one JSON-RPC message; there are no sessions or SSE streams.

export const MCP_PROTOCOL_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"] as const;

export type ToolHandlers = {
  listTodayTasks: () => Promise<unknown>;
  setTaskDone: (taskId: string, done: boolean) => Promise<unknown>;
  completeAllToday: () => Promise<unknown>;
  createQuickTask: (title: string, reminderTime: string | null) => Promise<unknown>;
};

export const MCP_TOOLS = [
  {
    name: "listar_tareas_hoy",
    title: "Listar las tareas de hoy",
    description:
      "Devuelve las rutinas diarias programadas para hoy y las tareas rápidas del día en Taskit, con su estado (done), repeticiones (count/target) y hora de aviso.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true },
  },
  {
    name: "marcar_tarea",
    title: "Marcar o desmarcar una tarea de hoy",
    description:
      "Marca como hecha (done: true) o pendiente (done: false) una rutina diaria o tarea rápida para el día de hoy. Usa el id que da listar_tareas_hoy.",
    inputSchema: {
      type: "object",
      properties: {
        taskId: { type: "string", description: "id de la tarea" },
        done: { type: "boolean", description: "true para hecha, false para pendiente", default: true },
      },
      required: ["taskId"],
      additionalProperties: false,
    },
    annotations: { destructiveHint: false, idempotentHint: true },
  },
  {
    name: "completar_todas_hoy",
    title: "Completar todas las tareas de hoy",
    description: "Marca como hechas todas las rutinas diarias y tareas rápidas de hoy que siguen pendientes.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { destructiveHint: false, idempotentHint: true },
  },
  {
    name: "crear_tarea_rapida",
    title: "Crear una tarea rápida para hoy",
    description: "Crea una tarea rápida (de un solo día) para hoy en Taskit.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string", minLength: 1, maxLength: 120 },
        reminderTime: { type: "string", pattern: "^\\d{2}:\\d{2}$", description: "Hora de aviso HH:MM, opcional" },
      },
      required: ["title"],
      additionalProperties: false,
    },
    annotations: { destructiveHint: false, idempotentHint: false },
  },
] as const;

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

async function callTool(name: unknown, args: Record<string, unknown>, handlers: ToolHandlers) {
  switch (name) {
    case "listar_tareas_hoy":
      return toolResult(await handlers.listTodayTasks());
    case "marcar_tarea": {
      if (typeof args.taskId !== "string" || !args.taskId.trim()) return toolError("Falta taskId");
      const done = args.done === undefined ? true : args.done;
      if (typeof done !== "boolean") return toolError("done debe ser true o false");
      return toolResult(await handlers.setTaskDone(args.taskId.trim(), done));
    }
    case "completar_todas_hoy":
      return toolResult(await handlers.completeAllToday());
    case "crear_tarea_rapida": {
      if (typeof args.title !== "string" || !args.title.trim()) return toolError("Falta title");
      const reminderTime = typeof args.reminderTime === "string" && args.reminderTime ? args.reminderTime : null;
      return toolResult(await handlers.createQuickTask(args.title, reminderTime));
    }
    default:
      return null;
  }
}

/** Handles one JSON-RPC message. Returns null for notifications (no reply). */
export async function handleMcpMessage(message: unknown, handlers: ToolHandlers): Promise<JsonRpcResponse | null> {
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
        serverInfo: { name: "taskit", title: "Taskit", version: "1.0.0" },
        instructions: "Herramientas para ver y completar las tareas diarias de Taskit.",
      });
    }
    case "ping":
      return ok(id, {});
    case "tools/list":
      return ok(id, { tools: MCP_TOOLS });
    case "tools/call": {
      const args = params.arguments && typeof params.arguments === "object" ? (params.arguments as Record<string, unknown>) : {};
      try {
        const result = await callTool(params.name, args, handlers);
        return result ? ok(id, result) : fail(id, -32602, `Unknown tool: ${String(params.name)}`);
      } catch (error) {
        return ok(id, toolError(error instanceof Error ? error.message : "Error inesperado"));
      }
    }
    default:
      return fail(id, -32601, `Method not found: ${request.method}`);
  }
}
