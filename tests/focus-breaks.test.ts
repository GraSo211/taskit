import { describe, expect, it } from "vitest";

import { breakAfter, DEFAULT_BREAKS, nextRound, parseBreaks, parseRounds } from "../src/lib/focus-breaks";

const MINUTE = 60_000;

describe("focus breaks", () => {
  it("gives the long break only when its turn comes", () => {
    const plan = { ...DEFAULT_BREAKS, minutes: 3, longMinutes: 20, longEvery: 2 };
    expect([1, 2, 3, 4].map((round) => breakAfter(plan, round).minutes)).toEqual([3, 20, 3, 20]);
    expect(breakAfter(plan, 0).long).toBe(false);
    expect(breakAfter({ ...plan, longEvery: 0 }, 4)).toEqual({ minutes: 3, long: false });
  });

  it("keeps the readable settings and replaces the rest", () => {
    const plan = { minutes: 10, longMinutes: 30, longEvery: 0, auto: true };
    expect(parseBreaks(JSON.stringify(plan))).toEqual(plan);
    expect(parseBreaks(JSON.stringify({ ...plan, minutes: 900, auto: "yes" }))).toEqual({ ...plan, minutes: DEFAULT_BREAKS.minutes, auto: false });
    for (const raw of [null, "{", "3", "null"]) expect(parseBreaks(raw)).toEqual(DEFAULT_BREAKS);
  });

  it("counts stretches in a row and starts over after a long time away", () => {
    const first = nextRound(parseRounds(null), 1000 * MINUTE, 1025 * MINUTE);
    expect(first).toEqual({ count: 1, endedAt: 1025 * MINUTE });
    const second = nextRound(parseRounds(JSON.stringify(first)), 1085 * MINUTE, 1110 * MINUTE);
    expect(second.count).toBe(2);
    expect(nextRound(second, 1210 * MINUTE, 1235 * MINUTE).count).toBe(1);
  });
});
