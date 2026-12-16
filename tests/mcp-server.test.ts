import { describe, expect, it, vi } from "vitest";

import { handleMcpMessage, MCP_TOOLS, type ToolHandlers } from "../src/lib/mcp-server";

function handlers(overrides: Partial<ToolHandlers> = {}): ToolHandlers {
  return {
    listTodayTasks: vi.fn(async () => [{ id: "t1", title: "Leer", done: false }]),
    setTaskDone: vi.fn(async (taskId, done) => ({ id: taskId, done })),
    completeAllToday: vi.fn(async () => ({ completed: 2 })),
    createQuickTask: vi.fn(async (title) => ({ id: "q1", title })),
    ...overrides,
  };
}

describe("handleMcpMessage", () => {
  it("negotiates a supported protocol version on initialize", async () => {
    const reply = await handleMcpMessage({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26" } }, handlers());
    expect(reply?.result).toMatchObject({ protocolVersion: "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "taskit" } });
  });

  it("falls back to the newest version for an unknown one", async () => {
    const reply = await handleMcpMessage({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "1999-01-01" } }, handlers());
    expect((reply?.result as { protocolVersion: string }).protocolVersion).toBe("2025-06-18");
  });

  it("does not answer notifications", async () => {
    expect(await handleMcpMessage({ jsonrpc: "2.0", method: "notifications/initialized" }, handlers())).toBeNull();
  });

  it("lists the tools", async () => {
    const reply = await handleMcpMessage({ jsonrpc: "2.0", id: "a", method: "tools/list" }, handlers());
    expect((reply?.result as { tools: unknown[] }).tools).toHaveLength(MCP_TOOLS.length);
  });

  it("marks a task done by default", async () => {
    const h = handlers();
    const reply = await handleMcpMessage({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "marcar_tarea", arguments: { taskId: "t1" } } }, h);
    expect(h.setTaskDone).toHaveBeenCalledWith("t1", true);
    expect(reply?.result).toMatchObject({ isError: false, structuredContent: { result: { id: "t1", done: true } } });
  });

  it("can unmark a task", async () => {
    const h = handlers();
    await handleMcpMessage({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "marcar_tarea", arguments: { taskId: "t1", done: false } } }, h);
    expect(h.setTaskDone).toHaveBeenCalledWith("t1", false);
  });

  it("reports a missing taskId as a tool error", async () => {
    const h = handlers();
    const reply = await handleMcpMessage({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "marcar_tarea", arguments: {} } }, h);
    expect(reply?.result).toMatchObject({ isError: true });
    expect(h.setTaskDone).not.toHaveBeenCalled();
  });

  it("turns a thrown error into a tool error", async () => {
    const h = handlers({ completeAllToday: vi.fn(async () => { throw new Error("Tarea no encontrada"); }) });
    const reply = await handleMcpMessage({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "completar_todas_hoy" } }, h);
    expect(reply?.result).toMatchObject({ isError: true, content: [{ text: "Tarea no encontrada" }] });
  });

  it("creates a quick task", async () => {
    const h = handlers();
    await handleMcpMessage({ jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "crear_tarea_rapida", arguments: { title: "Comprar piedras", reminderTime: "18:00" } } }, h);
    expect(h.createQuickTask).toHaveBeenCalledWith("Comprar piedras", "18:00");
  });

  it("rejects unknown tools and methods", async () => {
    const tool = await handleMcpMessage({ jsonrpc: "2.0", id: 6, method: "tools/call", params: { name: "borrar_todo" } }, handlers());
    expect(tool?.error?.code).toBe(-32602);
    const method = await handleMcpMessage({ jsonrpc: "2.0", id: 7, method: "resources/list" }, handlers());
    expect(method?.error?.code).toBe(-32601);
  });

  it("rejects malformed messages", async () => {
    expect((await handleMcpMessage([], handlers()))?.error?.code).toBe(-32600);
    expect((await handleMcpMessage({ id: 1, method: "ping" }, handlers()))?.error?.code).toBe(-32600);
  });
});
