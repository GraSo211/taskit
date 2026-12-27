import { describe, expect, it } from "vitest";

import { continueList, isList, noteLines, toggleNoteLine } from "../src/lib/note-text";

const LIST = "Súper\n- Pan\n- [x] Leche";

describe("note text", () => {
  it("tells list entries from plain lines", () => {
    expect(noteLines(LIST)).toEqual([
      { kind: "text", text: "Súper" }, { kind: "item", text: "Pan", done: false }, { kind: "item", text: "Leche", done: true },
    ]);
    expect(isList(LIST)).toBe(true);
    expect(isList("2 - 1 no es una lista\n-tampoco")).toBe(false);
  });

  it("ticks one entry and leaves the rest alone", () => {
    expect(toggleNoteLine(LIST, 1)).toBe("Súper\n- [x] Pan\n- [x] Leche");
    expect(toggleNoteLine(LIST, 2)).toBe("Súper\n- Pan\n- Leche");
    expect(toggleNoteLine(LIST, 0)).toBe(LIST);
  });

  it("continues a list on Enter and ends it on an empty entry", () => {
    expect(continueList("- Pan", 5)).toEqual({ text: "- Pan\n- ", caret: 8 });
    expect(continueList("- Pan\n- ", 8)).toEqual({ text: "- Pan\n", caret: 6 });
    expect(continueList("Pan", 3)).toBeNull();
  });
});

it("ticks an indented entry without moving it", () => {
  expect(toggleNoteLine("- a\n  - b", 1)).toBe("- a\n  - [x] b");
  expect(toggleNoteLine("- a\n  - [x] b", 1)).toBe("- a\n  - b");
});
