import type { CSSProperties } from "react";
import { useDayGrid } from "./day-grid";

type DailyPoint = { dateKey: string; completed: boolean; scheduled: boolean; count: number };
export type DailyGridCell = { dateKey: string; point?: DailyPoint; column: number; row: number };
export type TaskHistory = { daily?: { startDate: string; endDate: string; points: DailyPoint[] } };

const WEEKS = 12;
const ROWS = [["lun", "lunes"], ["", "martes"], ["mié", "miércoles"], ["", "jueves"], ["vie", "viernes"], ["", "sábado"], ["dom", "domingo"]];

function parseDateKey(dateKey: string) { const [year, month, day] = dateKey.split("-").map(Number); return new Date(Date.UTC(year, month - 1, day)); }
function dateKeyFromDate(date: Date) { return date.toISOString().slice(0, 10); }
function addDays(date: Date, days: number) { const result = new Date(date); result.setUTCDate(result.getUTCDate() + days); return result; }

/** Whole weeks, from Monday, that end in the one of the last point. */
export function buildDailyCalendarGrid(points: DailyPoint[], weeks = WEEKS): DailyGridCell[] {
  const lastPoint = points[points.length - 1];
  if (!lastPoint || weeks < 1) return [];
  const lastDate = parseDateKey(lastPoint.dateKey);
  const lastMonday = addDays(lastDate, -((lastDate.getUTCDay() + 6) % 7));
  const first = addDays(lastMonday, -(weeks - 1) * 7);
  const pointsByDate = new Map(points.map((point) => [point.dateKey, point]));
  return Array.from({ length: weeks * 7 }, (_, index) => {
    const dateKey = dateKeyFromDate(addDays(first, index));
    return { dateKey, point: pointsByDate.get(dateKey), column: Math.floor(index / 7), row: index % 7 };
  });
}

export function nextDailyCount(count: number, target: number) { return count >= target ? 0 : count + 1; }

const format = (dateKey: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("es", options).format(new Date(`${dateKey}T12:00:00`));

function describe({ point }: DailyGridCell, target: number) {
  if (!point) return "sin datos";
  if (point.completed) return target > 1 ? `${point.count} de ${target}, completada` : "completada";
  if (point.count > 0) return `${point.count} de ${target}`;
  return point.scheduled ? "pendiente" : "no tocaba";
}
const stateOf = ({ point }: DailyGridCell) => !point ? "none" : point.completed ? "done" : point.count > 0 ? "part" : point.scheduled ? "due" : "off";

/** The last twelve weeks, one square per day. Pressing a square corrects that day. */
export function CompletionChart({ history, title, targetCount = 1, todayKey, onCount }: {
  history?: TaskHistory; title: string; targetCount?: number; todayKey: string; onCount: (dateKey: string, count: number) => void;
}) {
  const grid = buildDailyCalendarGrid(history?.daily?.points ?? []);
  const editable = (cell: DailyGridCell) => cell.point !== undefined && cell.dateKey <= todayKey;
  const { onKeyDown, tabIndex } = useDayGrid(grid.filter(editable).map((cell) => cell.dateKey), todayKey, { right: 7, down: 1 });
  if (!history?.daily) return null;
  // A new routine has no use for the weeks before it existed.
  const first = grid.find((cell) => cell.point)?.column ?? 0;
  const cells = grid.filter((cell) => cell.column >= first);
  const columns = cells.filter((cell) => cell.row === 0);
  return <div className="hg" style={{ "--weeks": columns.length } as CSSProperties} role="group" aria-label={`Últimas doce semanas de ${title}. Usa las flechas para recorrerlas.`} onKeyDown={onKeyDown}>
    <span aria-hidden="true" />
    {columns.map((cell, index) => {
      const month = cell?.dateKey.slice(0, 7);
      // Two labels in a row would run into each other.
      const isNew = cell && month !== columns[index - 1]?.dateKey.slice(0, 7) && !(index === 0 && columns[1] && month !== columns[1].dateKey.slice(0, 7));
      return <span key={index} className="hg-month" aria-hidden="true">{isNew ? format(cell.dateKey, { month: "short" }) : ""}</span>;
    })}
    {ROWS.map(([label, name], row) => [
      <span key={name} className="hg-label" aria-hidden="true">{label}</span>,
      ...cells.filter((cell) => cell.row === row).map((cell) => {
        const count = cell.point?.count ?? 0;
        const text = `${format(cell.dateKey, { weekday: "long", day: "numeric", month: "long" })}: ${describe(cell, targetCount)}`;
        const props = { className: "hg-cell", "data-state": stateOf(cell), "data-today": cell.dateKey === todayKey };
        return editable(cell)
          ? <button key={cell.dateKey} type="button" {...props} data-day={cell.dateKey} tabIndex={tabIndex(cell.dateKey)} title={text} aria-label={text} aria-pressed={cell.point?.completed}
            onClick={() => onCount(cell.dateKey, nextDailyCount(count, targetCount))}>{count > 0 && !cell.point?.completed ? count : ""}</button>
          : <span key={cell.dateKey} {...props} aria-hidden="true" />;
      }),
    ])}
  </div>;
}

export function CompletionLegend() {
  return <p className="hg-legend">
    <span><i className="hg-cell" data-state="done" />Cumplida</span><span><i className="hg-cell" data-state="part" />A medias</span>
    <span><i className="hg-cell" data-state="due" />Pendiente</span><span><i className="hg-cell" data-state="off" />No tocaba</span>
    <span>Pulsa un día para corregirlo.</span>
  </p>;
}
