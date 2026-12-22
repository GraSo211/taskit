import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { defineTool, handleMcpMessage, type McpTool } from "../src/lib/mcp-server";

function tool(run: (args: { taskId: string; done: boolean }) => Promise<unknown> = async (args) => args): McpTool {
  return defineTool({
    name: "marcar",
    title: "Marcar",
    description: "Marca una tarea",
    annotations: { idempotentHint: true },
    input: z.strictObject({ taskId: z.string().trim().min(1), done: z.boolean().default(true) }),
    run,
  });
}

const call = (args: unknown, run?: Parameters<typeof tool>[0]) =>
  handleMcpMessage({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "marcar", arguments: args } }, [tool(run)]);

describe("handleMcpMessage", () => {
  it("negotiates a supported protocol version on initialize", async () => {
    const reply = await handleMcpMessage({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26" } }, [tool()]);
    expect(reply?.result).toMatchObject({ protocolVersion: "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "taskit" } });
  });

  it("falls back to the newest version for an unknown one", async () => {
    const reply = await handleMcpMessage({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "1999-01-01" } }, [tool()]);
    expect((reply?.result as { protocolVersion: string }).protocolVersion).toBe("2025-06-18");
  });

  it("does not answer notifications", async () => {
    expect(await handleMcpMessage({ jsonrpc: "2.0", method: "notifications/initialized" }, [tool()])).toBeNull();
  });

  it("lists the tools with a JSON schema generated from their input", async () => {
    const reply = await handleMcpMessage({ jsonrpc: "2.0", id: "a", method: "tools/list" }, [tool()]);
    expect((reply?.result as { tools: unknown[] }).tools).toEqual([{
      name: "marcar",
      title: "Marcar",
      description: "Marca una tarea",
      annotations: { idempotentHint: true },
      inputSchema: expect.objectContaining({ type: "object", required: ["taskId"], additionalProperties: false }),
    }]);
  });

  it("runs a tool with parsed arguments and defaults", async () => {
    const run = vi.fn(async () => ({ id: "t1" }));
    const reply = await call({ taskId: " t1 " }, run);
    expect(run).toHaveBeenCalledWith({ taskId: "t1", done: true });
    expect(reply?.result).toMatchObject({ isError: false, structuredContent: { result: { id: "t1" } } });
  });

  it.each([{}, { taskId: "t1", done: "no" }, { taskId: "t1", extra: 1 }, [], "t1"])("reports invalid arguments %j as a tool error", async (args) => {
    const run = vi.fn(async () => null);
    expect((await call(args, run))?.result).toMatchObject({ isError: true, content: [{ text: expect.stringContaining("Datos inválidos") }] });
    expect(run).not.toHaveBeenCalled();
  });

  it("turns a thrown error into a tool error", async () => {
    const reply = await call({ taskId: "t1" }, async () => { throw new Error("Tarea no encontrada"); });
    expect(reply?.result).toMatchObject({ isError: true, content: [{ text: "Tarea no encontrada" }] });
  });

  it("hides database error details", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const reply = await call({ taskId: "t1" }, async () => {
      throw Object.assign(new Error("Invalid prisma.task.update()"), { name: "PrismaClientKnownRequestError" });
    });
    expect(reply?.result).toMatchObject({ isError: true, content: [{ text: "Error inesperado" }] });
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it("rejects unknown tools and methods", async () => {
    const unknown = await handleMcpMessage({ jsonrpc: "2.0", id: 6, method: "tools/call", params: { name: "borrar_todo" } }, [tool()]);
    expect(unknown?.error?.code).toBe(-32602);
    const method = await handleMcpMessage({ jsonrpc: "2.0", id: 7, method: "resources/list" }, [tool()]);
    expect(method?.error?.code).toBe(-32601);
  });

  it("rejects malformed messages", async () => {
    expect((await handleMcpMessage([], [tool()]))?.error?.code).toBe(-32600);
    expect((await handleMcpMessage({ id: 1, method: "ping" }, [tool()]))?.error?.code).toBe(-32600);
  });
});
