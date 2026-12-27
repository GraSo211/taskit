import { expect, it } from "vitest";
import { capitalize, formatDay, formatMinutes, longDate } from "../src/lib/display-text";

it("keeps each date on its own day", () => {
  expect(longDate("2026-12-29")).toBe("martes, 29 de diciembre");
  expect(formatDay("2027-01-01", { day: "numeric" })).toBe("1");
});

it("tells minutes the way people do", () => {
  expect([0, 45, 60, 80, 125].map(formatMinutes)).toEqual(["0 min", "45 min", "1 h", "1 h 20 min", "2 h 5 min"]);
});

it("only touches the first letter", () => {
  expect([capitalize("día libre"), capitalize("")]).toEqual(["Día libre", ""]);
});
