export type BoardMove = "pending" | "active" | "done";

export function nextCompletionCount(current: number, target: number, destination: BoardMove): number {
  const safeTarget = Math.max(1, target);
  if (destination === "pending") return 0;
  if (destination === "active") {
    if (current >= safeTarget) return Math.max(1, safeTarget - 1);
    return Math.min(safeTarget, Math.max(1, current));
  }
  return Math.min(safeTarget, Math.max(0, current) + 1);
}
