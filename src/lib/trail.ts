import type { SubtaskTreeNode } from "./subtask-logic";

/** With more steps than this the dots would touch, so only the path itself tells the progress. */
export const MAX_TRAIL_DOTS = 18;

export type Trail = { done: number; total: number; next: string | null; dots: Array<{ left: number; top: number; done: boolean }> };

/** Only the steps without steps of their own count, as in the project's progress. */
function steps(nodes: readonly SubtaskTreeNode[]): SubtaskTreeNode[] {
  return nodes.flatMap((node) => node.children.length ? steps(node.children) : [node]);
}

/** Height of the path, in percent from the top, at a point between 0 (the start) and 1 (the flag). */
export function trailHeight(at: number): number {
  return 80 - 50 * at + 9 * Math.sin(at * Math.PI * 3.5);
}

/** Turns a project into a path uphill: what is done stays behind and the flag waits at the end. */
export function trailOf(subtasks: readonly SubtaskTreeNode[]): Trail {
  const all = steps(subtasks);
  const done = all.filter((step) => step.completed).length;
  const dots = all.length > MAX_TRAIL_DOTS ? [] : all.map((_, index) => {
    const at = (index + 1) / all.length;
    return { left: at * 100, top: trailHeight(at), done: index < done };
  });
  return { done, total: all.length, next: all.find((step) => !step.completed)?.title ?? null, dots };
}
