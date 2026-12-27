/** A line that starts with "- " is an entry of a list, and "- [x] " one already done. */
export type NoteLine = { kind: "text"; text: string } | { kind: "item"; text: string; done: boolean };

const ITEM = /^\s*[-*]\s+(?:\[([ xX])\]\s*)?(.*)$/;

export function noteLines(text: string): NoteLine[] {
  return text.split("\n").map((line) => {
    const item = ITEM.exec(line);
    return item ? { kind: "item", text: item[2], done: (item[1] ?? " ").toLowerCase() === "x" } : { kind: "text", text: line };
  });
}

export const isList = (text: string) => noteLines(text).some((line) => line.kind === "item");

export function toggleNoteLine(text: string, index: number): string {
  return text.split("\n").map((line, position) => {
    const item = position === index ? ITEM.exec(line) : null;
    if (!item) return line;
    const indent = line.slice(0, line.search(/\S/));
    return `${indent}- ${(item[1] ?? " ").toLowerCase() === "x" ? "" : "[x] "}${item[2]}`;
  }).join("\n");
}

/** Enter inside a list starts the next entry, and on an empty one it ends the list. Null leaves the key alone. */
export function continueList(text: string, caret: number): { text: string; caret: number } | null {
  const start = text.lastIndexOf("\n", caret - 1) + 1;
  const item = ITEM.exec(text.slice(start, caret));
  if (!item) return null;
  if (!item[2].trim()) return { text: text.slice(0, start) + text.slice(caret), caret: start };
  return { text: `${text.slice(0, caret)}\n- ${text.slice(caret)}`, caret: caret + 3 };
}
