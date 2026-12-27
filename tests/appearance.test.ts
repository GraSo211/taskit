import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

import { DEFAULT_LOOK, LOOK_SCRIPT, nextPalette, PALETTES, parseLook, phaseOfHour, resolveMode } from "../src/lib/appearance";

function runScript(stored: string | null, hour: number) {
  const dataset: Record<string, string> = {};
  class FixedDate { getHours() { return hour; } }
  runInNewContext(LOOK_SCRIPT, { document: { documentElement: { dataset } }, localStorage: { getItem: () => stored }, Date: FixedDate });
  return dataset;
}

describe("appearance", () => {
  it("falls back field by field when the stored look is not usable", () => {
    expect(parseLook(null)).toEqual(DEFAULT_LOOK);
    expect(parseLook("{broken")).toEqual(DEFAULT_LOOK);
    expect(parseLook("7")).toEqual(DEFAULT_LOOK);
    expect(parseLook('{"mode":"dark","palette":"verde","scene":"cielo"}')).toEqual({ mode: "dark", palette: DEFAULT_LOOK.palette, scene: "cielo" });
  });

  it("paints the same mode and palette before and after React starts", () => {
    for (const stored of [null, "{broken", '{"mode":"dark","palette":"oceano"}', '{"mode":"light","palette":"x"}', '{"mode":"auto"}']) {
      const look = parseLook(stored);
      for (let hour = 0; hour < 24; hour += 1) {
        expect(runScript(stored, hour)).toEqual({ mode: resolveMode(look.mode, hour), palette: look.palette });
      }
    }
  });

  it("goes through every palette and back to the first", () => {
    let palette = PALETTES[0] as (typeof PALETTES)[number];
    const seen = PALETTES.map(() => (palette = nextPalette(palette)));
    expect(new Set(seen).size).toBe(PALETTES.length);
    expect(palette).toBe(PALETTES[0]);
  });

  it("follows the light of the day", () => {
    expect([5, 11, 17, 20, 4].map(phaseOfHour)).toEqual(["manana", "mediodia", "tarde", "noche", "noche"]);
  });
});
