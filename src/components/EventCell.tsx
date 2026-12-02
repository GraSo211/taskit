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
  const tone = status === "COMPLETED" ? "vw-day-cell-completed" : status === "FAILED" ? "vw-day-cell-failed" : status === "PENDING" ? "vw-day-cell-pending" : status === "BLOCKED" ? "vw-day-cell-blocked" : "vw-day-cell-muted";
  const cellClass = `vw-day-cell grid min-h-11 min-w-11 place-items-center rounded-[.4rem] border text-sm font-semibold tabular-nums ${tone}${isToday ? " vw-day-cell-today" : ""}`;
  if (!canEdit) return <span className={cellClass} role="gridcell" aria-label={label} title={label} aria-current={isToday ? "date" : undefined}>{status === "COMPLETED" ? "✓" : status === "FAILED" ? "!" : status === "BLOCKED" ? "×" : status === "PENDING" ? "•" : ""}</span>;
  if (automatic) return <button type="button" className={`${cellClass} hover:brightness-125 focus-visible:z-10`} aria-label={`${label}. ${status === "FAILED" ? "Restaurar día" : "Marcar fallo"}`} aria-current={isToday ? "date" : undefined} title={status === "FAILED" ? "Restaurar día" : "Marcar fallo"} onClick={() => onOutcome(taskId, dateKey, status === "FAILED" ? null : "FAILED")}>{status === "FAILED" ? "!" : "•"}</button>;
  return <span className="flex min-h-11 min-w-11 items-center gap-1" role="gridcell" aria-label={label}>
    <button type="button" className={`vw-day-cell grid min-h-11 min-w-11 place-items-center rounded-[.4rem] border text-sm font-semibold focus-visible:z-10 ${outcome === "COMPLETED" ? "vw-day-cell-completed" : "vw-day-cell-muted hover:border-[color:var(--success)] hover:text-[color:var(--success)]"}${isToday ? " vw-day-cell-today" : ""}`} aria-label={`Completar ${dateKey}`} aria-current={isToday ? "date" : undefined} aria-pressed={outcome === "COMPLETED"} title="Completar" onClick={() => onOutcome(taskId, dateKey, outcome === "COMPLETED" ? null : "COMPLETED")}>✓</button>
    <button type="button" className={`vw-day-cell grid min-h-11 min-w-11 place-items-center rounded-[.4rem] border text-sm font-semibold focus-visible:z-10 ${outcome === "FAILED" ? "vw-day-cell-failed" : "vw-day-cell-muted hover:border-[color:var(--danger)] hover:text-[color:var(--danger)]"}${isToday ? " vw-day-cell-today" : ""}`} aria-label={`Marcar fallo el ${dateKey}`} aria-current={isToday ? "date" : undefined} aria-pressed={outcome === "FAILED"} title="Marcar fallo" onClick={() => onOutcome(taskId, dateKey, outcome === "FAILED" ? null : "FAILED")}>!</button>
  </span>;
}
