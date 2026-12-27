import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  noteFind: vi.fn(), noteCreate: vi.fn(), noteUpdate: vi.fn(), noteDelete: vi.fn(), taskCreate: vi.fn(),
  focusCreate: vi.fn(), checkinUpsert: vi.fn(), getOwnedTask: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/dal", () => ({ getOwnedTask: mocks.getOwnedTask, requireCurrentUser: async () => ({ id: "u1" }) }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    note: { findFirst: mocks.noteFind, create: mocks.noteCreate, update: mocks.noteUpdate, delete: mocks.noteDelete },
    task: { create: mocks.taskCreate },
    focusSession: { createMany: mocks.focusCreate },
    dayCheckin: { upsert: mocks.checkinUpsert },
    $transaction: (work: Promise<unknown>[]) => Promise.all(work),
  },
}));
const { createNote, deleteNote, noteToTask, updateNote } = await import("../src/app/actions/notes");
const { saveCheckin, saveFocusSession } = await import("../src/app/actions/day");

const note = { id: "n1", userId: "u1", text: "Comprar\n pan", color: "yellow", pinned: false, createdAt: new Date("2026-12-22T10:00:00Z") };
const session = { id: "0b6c3a52-6f0e-4d4e-9b53-3b8f1f0a2c11", minutes: 25, title: "Leer", startedAt: "2026-12-23T01:30:00.000Z", timezone: "America/Montevideo" };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.noteFind.mockResolvedValue(note);
  mocks.noteCreate.mockResolvedValue(note);
  mocks.noteUpdate.mockResolvedValue(note);
  mocks.taskCreate.mockResolvedValue({ id: "t1" });
});

describe("notes", () => {
  it("saves a note for the signed-in user", async () => {
    await createNote({ text: "  Hola  " });
    expect(mocks.noteCreate).toHaveBeenCalledWith({ data: { text: "Hola", color: "yellow", pinned: false, userId: "u1" } });
    await expect(createNote({ text: "   " })).rejects.toThrow();
  });

  it("changes only what it is given", async () => {
    await updateNote({ noteId: "n1", pinned: true });
    expect(mocks.noteUpdate).toHaveBeenCalledWith({ where: { id: "n1" }, data: { pinned: true } });
  });

  it("refuses the notes of others", async () => {
    mocks.noteFind.mockResolvedValue(null);
    await expect(updateNote({ noteId: "n1", pinned: true })).rejects.toThrow("not found");
    await expect(deleteNote({ noteId: "n1" })).rejects.toThrow("not found");
    await expect(noteToTask({ noteId: "n1", timezone: "UTC" })).rejects.toThrow("not found");
    expect(mocks.noteFind).toHaveBeenCalledWith({ where: { id: "n1", userId: "u1" } });
    expect(mocks.noteUpdate).not.toHaveBeenCalled();
    expect(mocks.noteDelete).not.toHaveBeenCalled();
  });

  it("turns a note into a task without a day, unless it is too long", async () => {
    expect(await noteToTask({ noteId: "n1", timezone: "UTC" })).toEqual({ id: "t1" });
    expect(mocks.taskCreate.mock.calls[0][0].data).toMatchObject({ title: "Comprar pan", undated: true, userId: "u1" });
    expect(mocks.noteDelete).toHaveBeenCalledWith({ where: { id: "n1" } });
    vi.clearAllMocks();
    mocks.noteFind.mockResolvedValue({ ...note, text: "a".repeat(121) });
    await expect(noteToTask({ noteId: "n1", timezone: "UTC" })).rejects.toThrow("too long");
    expect(mocks.noteDelete).not.toHaveBeenCalled();
  });
});

describe("focus sessions", () => {
  it("keeps the day it started in, where the user was", async () => {
    await saveFocusSession(session);
    expect(mocks.focusCreate).toHaveBeenCalledWith({
      data: [expect.objectContaining({ id: session.id, userId: "u1", minutes: 25, taskId: null, date: new Date("2026-12-22T00:00:00Z") })],
      skipDuplicates: true,
    });
  });

  it("keeps the session when its task no longer exists", async () => {
    mocks.getOwnedTask.mockResolvedValue(null);
    await saveFocusSession({ ...session, taskId: "gone" });
    expect(mocks.focusCreate.mock.calls[0][0].data[0].taskId).toBeNull();
  });
});

describe("check-ins", () => {
  it("does not touch the field left out", async () => {
    await saveCheckin({ dateKey: "2026-12-22", mood: 4 });
    const date = new Date("2026-12-22T00:00:00Z");
    expect(mocks.checkinUpsert).toHaveBeenCalledWith({
      where: { userId_date: { userId: "u1", date } }, create: { userId: "u1", date, mood: 4 }, update: { mood: 4 },
    });
    await expect(saveCheckin({ dateKey: "2026-12-22" })).rejects.toThrow();
    await expect(saveCheckin({ dateKey: "2026-12-22", energy: 6 })).rejects.toThrow();
  });

  it("keeps the line of the day, and deletes it once emptied", async () => {
    await saveCheckin({ dateKey: "2026-12-22", line: "  Terminé el libro " });
    expect(mocks.checkinUpsert.mock.lastCall?.[0].update).toEqual({ line: "Terminé el libro" });
    await saveCheckin({ dateKey: "2026-12-22", line: "" });
    expect(mocks.checkinUpsert.mock.lastCall?.[0].update).toEqual({ line: null });
  });
});
