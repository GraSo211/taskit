import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Listener = (event: Record<string, unknown>) => void;
const source = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
const offlinePage = { name: "offline" };

function startWorker({ cached = true } = {}) {
  const listeners = new Map<string, Listener>();
  const stored = { add: vi.fn(async () => { if (!cached) throw new Error("no network"); }) };
  const caches = {
    open: vi.fn(async () => stored), keys: vi.fn(async () => ["taskit-offline-0", "taskit-offline-1", "other"]),
    delete: vi.fn(), match: vi.fn(async () => (cached ? offlinePage : undefined)),
  };
  const self = {
    addEventListener: (type: string, listener: Listener) => listeners.set(type, listener),
    skipWaiting: vi.fn(), registration: { showNotification: vi.fn(async () => undefined) },
  };
  const fetch = vi.fn();
  runInNewContext(source, { self, caches, fetch, Request: class { constructor(readonly url: string) {} } });
  /** Fires an event and waits for whatever the worker promised about it. */
  const fire = async (type: string, event: Record<string, unknown> = {}) => {
    let promised: unknown;
    const keep = vi.fn((value: unknown) => { promised = value; });
    listeners.get(type)!({ ...event, waitUntil: keep, respondWith: keep });
    return { answered: keep.mock.calls.length > 0, value: await promised };
  };
  return { fire, fetch, caches, self };
}

let worker: ReturnType<typeof startWorker>;
beforeEach(() => { worker = startWorker(); });

describe("opening a page", () => {
  const navigation = { request: { mode: "navigate" }, preloadResponse: Promise.resolve(undefined) };

  it("always goes to the network first", async () => {
    worker.fetch.mockResolvedValue("page");
    expect((await worker.fire("fetch", navigation)).value).toBe("page");
    expect((await worker.fire("fetch", { ...navigation, preloadResponse: Promise.resolve("early") })).value).toBe("early");
  });

  it("shows the saved page only when there is no connection", async () => {
    worker.fetch.mockRejectedValue(new TypeError("Failed to fetch"));
    expect((await worker.fire("fetch", navigation)).value).toBe(offlinePage);
  });

  it("leaves actions, data and files alone", async () => {
    expect((await worker.fire("fetch", { request: { mode: "cors" } })).answered).toBe(false);
  });
});

describe("installing", () => {
  it("works for notifications even if the page could not be saved", async () => {
    worker = startWorker({ cached: false });
    await worker.fire("install");
    expect(worker.self.skipWaiting).toHaveBeenCalled();
  });

  it("deletes only its own old copies", async () => {
    await worker.fire("activate");
    expect(worker.caches.delete.mock.calls).toEqual([["taskit-offline-0"]]);
  });
});

it("shows a notification whose content cannot be read", async () => {
  await worker.fire("push", { data: { json: () => { throw new Error("not JSON"); } } });
  expect(worker.self.registration.showNotification).toHaveBeenCalledWith("Taskit", expect.objectContaining({ data: { url: "/" } }));
});
