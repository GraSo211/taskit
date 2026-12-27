import { describe, expect, it } from "vitest";
import type { SubtaskTreeNode } from "@/lib/subtask-logic";
import { MAX_TRAIL_DOTS, trailHeight, trailOf } from "@/lib/trail";

const step = (title: string, completed = false, children: SubtaskTreeNode[] = []): SubtaskTreeNode => ({ id: title, parentId: null, title, position: 0, completed, children });

describe("trailOf", () => {
  it("counts only the steps that have none of their own", () => {
    const trail = trailOf([step("Casa", false, [step("Cajas", true), step("Flete")]), step("Llaves", true)]);
    expect(trail).toMatchObject({ done: 2, total: 3, next: "Flete" });
  });
  it("leaves what is done behind, whatever the order it was done in", () => {
    const trail = trailOf([step("a"), step("b", true), step("c")]);
    expect(trail.dots.map((dot) => dot.done)).toEqual([true, false, false]);
    expect(trail.next).toBe("a");
  });
  it("puts the last step at the flag", () => {
    expect(trailOf([step("a"), step("b")]).dots.at(-1)).toMatchObject({ left: 100, top: trailHeight(1) });
  });
  it("has no dots without steps or with too many", () => {
    expect(trailOf([])).toEqual({ done: 0, total: 0, next: null, dots: [] });
    expect(trailOf(Array.from({ length: MAX_TRAIL_DOTS + 1 }, (_, index) => step(String(index)))).dots).toEqual([]);
  });
  it("stays inside the drawing", () => {
    for (let at = 0; at <= 1; at += .01) { expect(trailHeight(at)).toBeGreaterThan(15); expect(trailHeight(at)).toBeLessThan(95); }
  });
});
