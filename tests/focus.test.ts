import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getOwnedTask: vi.fn(), count: vi.fn(), update: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/dal", () => ({ getOwnedTask: mocks.getOwnedTask, requireCurrentUser: async () => ({ id: "u1" }) }));
vi.mock("@/lib/prisma", () => {
  const task = { count: mocks.count, update: mocks.update };
  return { prisma: { task, $transaction: (work: (client: unknown) => unknown) => work({ task }) } };
});
const { setTaskFocus } = await import("../src/app/actions/focus");

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ now: new Date("2026-12-23T12:00:00.000Z") });
  mocks.getOwnedTask.mockResolvedValue({ id: "t1", type: "ONE_OFF", frequency: null, timezone: "UTC", undated: false });
  mocks.count.mockResolvedValue(2);
});

describe("setTaskFocus", () => {
  const today = new Date("2026-12-23T00:00:00.000Z");

  it("picks a task for today and plans the ones without a day", async () => {
    await setTaskFocus({ taskId: "t1", focused: true });
    expect(mocks.update).toHaveBeenCalledWith({ where: { id: "t1" }, data: { focusDate: today } });
    mocks.getOwnedTask.mockResolvedValue({ id: "t1", type: "ONE_OFF", frequency: null, timezone: "UTC", undated: true });
    await setTaskFocus({ taskId: "t1", focused: true });
    expect(mocks.update).toHaveBeenLastCalledWith({ where: { id: "t1" }, data: { focusDate: today, undated: false, startDate: today } });
  });

  it("refuses a fourth one, but always lets go", async () => {
    mocks.count.mockResolvedValue(3);
    await expect(setTaskFocus({ taskId: "t1", focused: true })).rejects.toThrow("Only 3");
    expect(mocks.update).not.toHaveBeenCalled();
    await setTaskFocus({ taskId: "t1", focused: false });
    expect(mocks.update).toHaveBeenCalledWith({ where: { id: "t1" }, data: { focusDate: null } });
  });

  it("refuses projects and weekly goals", async () => {
    mocks.getOwnedTask.mockResolvedValue({ id: "t1", type: "ROUTINE", frequency: "WEEKLY", timezone: "UTC" });
    await expect(setTaskFocus({ taskId: "t1", focused: true })).rejects.toThrow("not found");
  });
});
