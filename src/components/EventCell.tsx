import type { EventDayStatus, EventMode, EventDayOutcome } from "@/lib/event-logic";

type EventCellProps = {
  taskId: string;
  dateKey: string;
  todayKey: string;
  status: EventDayStatus;
  outcome: EventDayOutcome | null;
  mode: EventMode;
  onOutcome: (taskId: string, dateKey: string, outcome: EventDayOutcome | null) => void;
};

const statusText: Record<EventDayStatus, string> = { UPCOMING: "próximo", PENDING: "pendiente", COMPLETED: "completado", FAILED: "fallo", BLOCKED: "bloqueado" };

export function EventCell({ taskId, dateKey, todayKey, status, outcome, mode, onOutcome }: EventCellProps) {
  const isToday = dateKey === todayKey;
  const canEdit = dateKey <= todayKey && status !== "BLOCKED" && (status === "PENDING" || status === "COMPLETED" || status === "FAILED");
  const automatic = mode === "AUTOMATIC";
  const label = `${dateKey}: ${statusText[status]}${isToday ? ", hoy" : ""}`;
  const cellStyle = status === "COMPLETED"
    ? "border-[color:var(--accent)] bg-[color:var(--accent)] text-[color:var(--canvas)]"
    : status === "FAILED"
      ? "border-[color:var(--danger)] bg-[color:var(--canvas-raised)] text-[color:var(--danger)]"
      : status === "PENDING"
        ? "border-[color:var(--warm)] bg-[color:var(--surface-raised)] text-[color:var(--warm)]"
        : status === "BLOCKED"
          ? "border-dashed border-[color:var(--line-strong)] bg-[color:var(--surface)] text-[color:var(--text-muted)]"
          : "border-[color:var(--line)] bg-[color:var(--canvas-raised)] text-[color:var(--text-muted)]";
  const cellClass = `grid min-h-11 min-w-11 place-items-center rounded-[.4rem] border text-sm font-semibold tabular-nums ${cellStyle}${isToday ? " ring-1 ring-[color:var(--accent-soft)] ring-offset-1 ring-offset-[color:var(--canvas)]" : ""}`;
  if (!canEdit) return <span className={cellClass} role="gridcell" aria-label={label} title={label}>{status === "COMPLETED" ? "✓" : status === "FAILED" ? "!" : status === "BLOCKED" ? "×" : status === "PENDING" ? "•" : ""}</span>;
  if (automatic) return <button type="button" className={`${cellClass} transition-[filter] hover:brightness-110 focus-visible:z-10`} aria-label={`${label}. ${status === "FAILED" ? "Restaurar día" : "Marcar fallo"}`} title={status === "FAILED" ? "Restaurar día" : "Marcar fallo"} onClick={() => onOutcome(taskId, dateKey, status === "FAILED" ? null : "FAILED")}>{status === "FAILED" ? "!" : "•"}</button>;
  return <span className="flex min-h-11 min-w-11 items-center gap-1" role="gridcell" aria-label={label}>
    <button type="button" className={`grid min-h-11 min-w-11 place-items-center rounded-[.4rem] border text-sm font-semibold transition-colors focus-visible:z-10 ${outcome === "COMPLETED" ? "border-[color:var(--accent)] bg-[color:var(--accent)] text-[color:var(--canvas)]" : "border-[color:var(--line-strong)] bg-[color:var(--surface-raised)] text-[color:var(--text-muted)] hover:border-[color:var(--accent)] hover:text-[color:var(--accent-soft)]"}`} aria-label={`Completar ${dateKey}`} aria-pressed={outcome === "COMPLETED"} title="Completar" onClick={() => onOutcome(taskId, dateKey, outcome === "COMPLETED" ? null : "COMPLETED")}>✓</button>
    <button type="button" className={`grid min-h-11 min-w-11 place-items-center rounded-[.4rem] border text-sm font-semibold transition-colors focus-visible:z-10 ${outcome === "FAILED" ? "border-[color:var(--danger)] bg-[color:var(--danger)] text-[color:var(--canvas)]" : "border-[color:var(--line-strong)] bg-[color:var(--surface-raised)] text-[color:var(--text-muted)] hover:border-[color:var(--danger)] hover:text-[color:var(--danger)]"}`} aria-label={`Marcar fallo el ${dateKey}`} aria-pressed={outcome === "FAILED"} title="Marcar fallo" onClick={() => onOutcome(taskId, dateKey, outcome === "FAILED" ? null : "FAILED")}>!</button>
  </span>;
}
