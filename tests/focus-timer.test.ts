import { describe, expect, it } from "vitest";

import { formatClock, minutesAtAngle, minutesSpent, parseTimer, pauseTimer, resumeTimer, startTimer, timeLeft } from "../src/lib/focus-timer";

const NOW = Date.UTC(2026, 11, 22, 12);
const MINUTE = 60_000;
const timer = startTimer({ id: "f1", minutes: 25, taskId: null, title: "Leer" }, NOW);

describe("focus timer", () => {
  it("counts the time away and stops at zero", () => {
    expect(timeLeft(timer, NOW + 10 * MINUTE)).toBe(15 * MINUTE);
    expect(minutesSpent(timer, NOW + 10 * MINUTE + 59_000)).toBe(10);
    expect(timeLeft(timer, NOW + 90 * MINUTE)).toBe(0);
    expect(minutesSpent(timer, NOW + 90 * MINUTE)).toBe(25);
  });

  it("does not run while paused", () => {
    const paused = pauseTimer(timer, NOW + 5 * MINUTE);
    expect(timeLeft(paused, NOW + 60 * MINUTE)).toBe(20 * MINUTE);
    const resumed = resumeTimer(paused, NOW + 60 * MINUTE);
    expect(timeLeft(resumed, NOW + 70 * MINUTE)).toBe(10 * MINUTE);
    expect(resumeTimer(resumed, NOW + 80 * MINUTE)).toBe(resumed);
  });

  it("survives a reload and ignores what it cannot read", () => {
    expect(parseTimer(JSON.stringify(timer))).toEqual(timer);
    for (const raw of [null, "{", "3", "{}", JSON.stringify({ ...timer, minutes: 900 }), JSON.stringify({ ...timer, endsAt: "x" })]) {
      expect(parseTimer(raw)).toBeNull();
    }
  });

  it("formats the clock without showing 0:00 early", () => {
    expect([25 * MINUTE, 61_000, 400, 0].map(formatClock)).toEqual(["25:00", "1:01", "0:01", "0:00"]);
  });

  it("reads the dial without jumping over twelve", () => {
    expect(minutesAtAngle(90, 10)).toBe(15);
    expect(minutesAtAngle(-90, 40)).toBe(45);
    expect(minutesAtAngle(6, 58)).toBe(60);
    expect(minutesAtAngle(354, 2)).toBe(1);
    expect(minutesAtAngle(0, 5)).toBe(1);
  });
});

describe("breaks", () => {
  it("keeps being a break after a reload, and focus never becomes one", () => {
    const plan = { id: "a", minutes: 5, taskId: null, title: "Descanso" };
    expect(parseTimer(JSON.stringify(startTimer({ ...plan, rest: true }, 0)))?.rest).toBe(true);
    expect(parseTimer(JSON.stringify(startTimer(plan, 0)))?.rest).toBeUndefined();
  });
});
