import { describe, expect, it } from "vitest";

import { nextCompletionCount } from "../src/lib/board-logic";

describe("nextCompletionCount", () => {
  describe("target 1", () => {
    it("resets to zero when moved to pending", () => {
      expect(nextCompletionCount(1, 1, "pending")).toBe(0);
      expect(nextCompletionCount(0, 1, "pending")).toBe(0);
    });

    it("keeps a single repetition in active and never leaves it empty", () => {
      expect(nextCompletionCount(1, 1, "active")).toBe(1);
      expect(nextCompletionCount(0, 1, "active")).toBe(1);
    });

    it("completes in one step when moved to done", () => {
      expect(nextCompletionCount(0, 1, "done")).toBe(1);
      expect(nextCompletionCount(1, 1, "done")).toBe(1);
    });
  });

  describe("target greater than 1", () => {
    it("resets to zero when moved to pending", () => {
      expect(nextCompletionCount(3, 5, "pending")).toBe(0);
      expect(nextCompletionCount(5, 5, "pending")).toBe(0);
    });

    it("preserves partial progress when moved to active", () => {
      expect(nextCompletionCount(0, 5, "active")).toBe(1);
      expect(nextCompletionCount(2, 5, "active")).toBe(2);
      expect(nextCompletionCount(5, 5, "active")).toBe(4);
    });

    it("adds exactly one repetition per done move", () => {
      expect(nextCompletionCount(0, 5, "done")).toBe(1);
      expect(nextCompletionCount(2, 5, "done")).toBe(3);
      expect(nextCompletionCount(5, 5, "done")).toBe(5);
    });
  });

  it("treats a non-positive target as a single repetition", () => {
    expect(nextCompletionCount(0, 0, "done")).toBe(1);
    expect(nextCompletionCount(0, 0, "active")).toBe(1);
  });
});
