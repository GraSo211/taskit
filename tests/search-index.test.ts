import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ findTasks: vi.fn(), findPayments: vi.fn(), getNotes: vi.fn() }));
vi.mock("@/lib/dal", () => ({ requireCurrentUser: async () => ({ id: "u1" }) }));
vi.mock("@/lib/personal-data", () => ({ getNotes: mocks.getNotes }));
vi.mock("@/lib/prisma", () => ({ prisma: { task: { findMany: mocks.findTasks }, payment: { findMany: mocks.findPayments } } }));
const { getSearchIndex } = await import("../src/lib/search-index");

const now = new Date("2026-12-28T01:30:00.000Z");
const task = { id: "t", type: "ONE_OFF", title: "Tarea", frequency: null, undated: false, startDate: new Date("2026-12-27T00:00:00Z"), timezone: "America/Argentina/Cordoba", subtasks: [] };
const byId = async () => Object.fromEntries((await getSearchIndex(now)).map((item) => [item.id, item]));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.findTasks.mockResolvedValue([]);
  mocks.findPayments.mockResolvedValue([]);
  mocks.getNotes.mockResolvedValue([]);
});

it("sends each one-off task to the page that shows it", async () => {
  mocks.findTasks.mockResolvedValue([
    { ...task, id: "hoy" }, { ...task, id: "suelta", undated: true }, { ...task, id: "vieja", startDate: new Date("2026-11-05T00:00:00Z") },
  ]);
  const found = await byId();
  expect(found.hoy).toMatchObject({ detail: "Tarea de hoy", href: "/" });
  expect(found.suelta).toMatchObject({ detail: "Tarea sin fecha", href: "/" });
  expect(found.vieja.href).toBe("/calendar?month=2026-11");
});

it("finds the steps of a project inside it", async () => {
  mocks.findTasks.mockResolvedValue([{ ...task, id: "p", type: "PROJECT", title: "Mudanza", subtasks: [{ id: "s", title: "Cajas" }] }]);
  expect((await byId()).s).toEqual({ id: "s", kind: "SUBTASK", title: "Cajas", detail: "En Mudanza", href: "/projects/p" });
});

it("names a note by its first line", async () => {
  mocks.getNotes.mockResolvedValue([{ id: "n", text: "\nSuper\nleche\npan", color: "yellow", pinned: false, createdAt: "" }]);
  expect((await byId()).n).toMatchObject({ title: "Super", detail: "Nota: leche, pan" });
});

it("only looks among what the user has active", async () => {
  await getSearchIndex(now);
  expect(mocks.findTasks.mock.calls[0][0].where).toMatchObject({ userId: "u1", isActive: true, deletedAt: null });
  expect(mocks.findPayments.mock.calls[0][0].where).toEqual({ userId: "u1", active: true });
});
