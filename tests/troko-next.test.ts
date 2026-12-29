import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ dashboard: vi.fn(), user: vi.fn(), notices: vi.fn(), update: vi.fn(), upcoming: vi.fn() }));

vi.mock("@/lib/dal", () => ({ getDashboardData: mocks.dashboard }));
vi.mock("@/lib/mcp-tasks", () => ({ getUserTimezone: async () => "America/Argentina/Buenos_Aires" }));
vi.mock("@/lib/google-calendar", () => ({ upcomingEvents: mocks.upcoming }));
vi.mock("@/lib/troko-link", () => ({ userForTroko: mocks.user }));
vi.mock("@/lib/prisma", () => ({
  prisma: { notificationLog: { findMany: mocks.notices, updateMany: vi.fn() }, trokoDevice: { update: mocks.update } },
}));

const { getTrokoNext } = await import("@/lib/troko-next");
const { GET } = await import("@/app/api/troko/avisos/route");

const NOW = new Date("2026-12-28T18:00:00Z"); // 15:00 in Buenos Aires.
const quick = (title: string, reminderTime: string | null, completed = false) => ({ id: title, title, reminderTime, completed, carried: false });
const day = (...quickTasks: unknown[]) => mocks.dashboard.mockResolvedValue({ quickTasks, tasks: [], events: [], undatedTasks: [] });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.user.mockResolvedValue({ id: "u1" });
  mocks.upcoming.mockResolvedValue(null);
  mocks.notices.mockResolvedValue([{ id: "n1", type: "OVERDUE", title: "Vencida: Pan", body: "" }]);
});

describe("getTrokoNext", () => {
  it("prefers what is still to come over what is late", async () => {
    day(quick("Tarde", "09:00"), quick("Hecha", "16:00", true), quick("Dentista", "17:30"), quick("Leer", null));
    expect(await getTrokoNext("u1", NOW)).toEqual({ pending: 3, next: { title: "Dentista", time: "17:30" } });
  });

  it("falls back to the first pending, or to nothing", async () => {
    day(quick("Leer", null), quick("Tarde", "09:00"));
    expect(await getTrokoNext("u1", NOW)).toEqual({ pending: 2, next: { title: "Tarde", time: "09:00" } });
    day(quick("Hecha", "16:00", true));
    expect(await getTrokoNext("u1", NOW)).toEqual({ pending: 0, next: null });
  });
});

describe("GET /api/troko/avisos", () => {
  const get = async (query = "") => (await GET(new Request(`http://localhost/api/troko/avisos${query}`))).json();

  it("adds today only when asked", async () => {
    day(quick("Leer", null));
    expect(await get()).toEqual({ linked: true, notices: [{ id: "n1", text: "Vencida: Pan" }] });
    expect(mocks.dashboard).not.toHaveBeenCalled();
    expect(await get("?today=1")).toMatchObject({ today: { pending: 1, next: { title: "Leer", time: null } } });
  });

  it("adds the next events of the calendar", async () => {
    day();
    expect(await get("?today=1")).not.toHaveProperty("events");
    mocks.upcoming.mockResolvedValue([{ id: "e", title: "Dentista", startsAt: 1798480800 }]);
    expect(await get("?today=1")).toMatchObject({ events: [{ id: "e", title: "Dentista", startsAt: 1798480800 }] });
    expect(await get()).not.toHaveProperty("events");
  });

  it("still delivers the notices when today fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.dashboard.mockRejectedValue(new Error("db"));
    mocks.upcoming.mockRejectedValue(new Error("google"));
    expect(await get("?today=1")).toEqual({ linked: true, notices: [{ id: "n1", text: "Vencida: Pan" }] });
  });
});
