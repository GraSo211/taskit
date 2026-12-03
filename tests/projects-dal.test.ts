import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  findTasks: vi.fn(),
  findTask: vi.fn(),
}));

vi.mock("next/headers", () => ({ headers: vi.fn(async () => new Headers()) }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: mocks.getSession } } }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    task: { findMany: mocks.findTasks, findFirst: mocks.findTask },
  },
}));

const { getProjectsData, getProjectDetailData } = await import("../src/lib/dal");

const project = {
  id: "project-1",
  userId: "user-1",
  type: "PROJECT",
  title: "Launch",
  description: "Ship it",
  reminderTime: "09:30",
  timezone: "America/Los_Angeles",
  startDate: new Date("2026-09-01T00:00:00.000Z"),
  isActive: true,
  subtasks: [
    { id: "sub-2", parentId: null, title: "Ship", position: 1, completed: false },
    { id: "sub-1", parentId: null, title: "Draft", position: 0, completed: true },
  ],
};

describe("getProjectsData", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSession.mockResolvedValue({
      user: { id: "user-1", name: "User", email: "santigs211@gmail.com", image: null },
    });
    mocks.findTasks.mockResolvedValue([project]);
  });

  it("queries only active project tasks owned by the user", async () => {
    await getProjectsData();

    expect(mocks.findTasks).toHaveBeenCalledWith({
      where: { userId: "user-1", type: "PROJECT", isActive: true, deletedAt: null },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      include: { subtasks: { orderBy: { position: "asc" } } },
    });
  });

  it("maps the ordered subtask tree, progress and start date", async () => {
    const data = await getProjectsData();

    expect(data.user).toMatchObject({ id: "user-1" });
    expect(data.projects).toHaveLength(1);
    expect(data.projects[0]).toMatchObject({
      id: "project-1",
      title: "Launch",
      description: "Ship it",
      startDate: "2026-09-01",
      completed: false,
    });
    expect(data.projects[0].subtasks.map(({ id }) => id)).toEqual(["sub-1", "sub-2"]);
    expect(data.projects[0].progress).toMatchObject({ completed: 1, target: 2 });
  });

  it("includes projects whose start date is in the future", async () => {
    mocks.findTasks.mockResolvedValue([
      { ...project, startDate: new Date("2099-01-01T00:00:00.000Z") },
    ]);

    const data = await getProjectsData();

    expect(data.projects.map(({ id }) => id)).toEqual(["project-1"]);
  });
});

describe("getProjectDetailData", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSession.mockResolvedValue({
      user: { id: "user-1", name: "User", email: "santigs211@gmail.com", image: null },
    });
    mocks.findTask.mockResolvedValue(project);
  });

  it("returns null when the project does not exist", async () => {
    mocks.findTask.mockResolvedValue(null);

    await expect(getProjectDetailData("missing")).resolves.toBeNull();
    expect(mocks.findTask).toHaveBeenCalledWith({
      where: { id: "missing", userId: "user-1", type: "PROJECT", deletedAt: null },
      include: { subtasks: { orderBy: [{ parentId: "asc" }, { position: "asc" }] } },
    });
  });

  it("returns timezone, reminder time and the subtask tree", async () => {
    const data = await getProjectDetailData("project-1");

    expect(data?.project).toMatchObject({
      id: "project-1",
      startDate: "2026-09-01",
      timezone: "America/Los_Angeles",
      reminderTime: "09:30",
    });
    expect(data?.project.subtasks.map(({ id }) => id)).toEqual(["sub-1", "sub-2"]);
    expect(data?.project.progress).toMatchObject({ completed: 1, target: 2 });
  });
});
