import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ projects: vi.fn(), addSubtask: vi.fn(), createTask: vi.fn(), setSubtaskCompletion: vi.fn() }));

vi.mock("@/lib/dal", () => ({ getProjectsData: mocks.projects }));
vi.mock("@/app/actions/tasks", () => ({
  addSubtask: mocks.addSubtask, createTask: mocks.createTask, setSubtaskCompletion: mocks.setSubtaskCompletion,
}));

const { runListCommand } = await import("@/lib/troko-lists");
const DAY = { startDate: "2026-12-28", timezone: "America/Argentina/Buenos_Aires" };
const node = (id: string, title: string, completed = false, children: unknown[] = []) => ({ id, title, completed, children });
const run = (op: "read" | "add" | "done" | "undo", list = "", ...items: string[]) => runListCommand({ op, list, items }, DAY);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.projects.mockResolvedValue({
    projects: [
      { id: "p1", title: "Compras", subtasks: [node("s1", "Leche"), node("s2", "Pan", true), node("s3", "Pan rallado"), node("s4", "Café")] },
      { id: "p2", title: "Mudanza", subtasks: [node("g", "Cocina", false, [node("s5", "Embalar platos"), node("s6", "Vender mesa", true)])] },
    ],
  });
});

describe("lists", () => {
  it("reads what is missing, and the names of the lists", async () => {
    expect(await run("read", "compras")).toBe("Falta en Compras:\n- Leche\n- Pan rallado\n- Café");
    expect(await run("read", "mudanza")).toBe("Falta en Mudanza:\n- Embalar platos");
    expect(await run("read")).toBe("Listas:\n- Compras: 3 pendientes\n- Mudanza: 1 pendientes");
    await expect(run("read", "viaje")).rejects.toThrow("No hay una lista viaje");
  });

  it("adds without repeating, and brings back what was bought", async () => {
    expect(await run("add", "", "leche", "pan", "huevos", "Huevos")).toBe("Agregado a Compras: Pan, huevos\nYa estaba en Compras: leche, Huevos");
    expect(mocks.setSubtaskCompletion.mock.calls).toEqual([[{ taskId: "p1", subtaskId: "s2", completed: false }]]);
    expect(mocks.addSubtask.mock.calls).toEqual([[{ taskId: "p1", title: "huevos" }]]);
  });

  it("creates the list the first time", async () => {
    mocks.projects.mockResolvedValue({ projects: [] });
    expect(await run("add", "", "leche")).toBe("Agregado a Compras: leche");
    expect(mocks.createTask).toHaveBeenCalledWith({ type: "PROJECT", title: "Compras", ...DAY, subtasks: [{ title: "leche" }] });
    expect(await run("read")).toBe("Todavía no hay listas");
  });

  it("ticks what it finds and says what it does not", async () => {
    expect(await run("done", "", "cafe", "yerba")).toBe("Tachado en Compras: Café\nNo encontré yerba\nQuedan 2");
    expect(mocks.setSubtaskCompletion.mock.calls).toEqual([[{ taskId: "p1", subtaskId: "s4", completed: true }]]);
  });

  it("ticks everything only when asked", async () => {
    expect(await run("done", "", "*")).toContain("No queda nada pendiente");
    expect(mocks.setSubtaskCompletion).toHaveBeenCalledTimes(3);
    await expect(run("done")).rejects.toThrow("Falta decir qué");
  });

  it("does not guess between similar things", async () => {
    expect(await run("done", "mudanza", "e")).toContain("Tachado en Mudanza: Embalar platos");
    mocks.setSubtaskCompletion.mockClear();
    expect(await run("done", "", "e")).toContain("Hay varias parecidas a e");
    expect(mocks.setSubtaskCompletion).not.toHaveBeenCalled();
  });
});
