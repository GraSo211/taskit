import { addDays, type DateKey } from "./task-time";

export type YearDay = { dateKey: DateKey; count: number; level: 0 | 1 | 2 | 3 | 4 };
export type YearSummary = {
  year: number;
  todayKey: DateKey;
  days: YearDay[];
  total: number;
  activeDays: number;
  months: Array<{ month: number; total: number; activeDays: number }>;
};

/** One entry per calendar day. The fullest day of the year sets the scale. */
export function summarizeYear(year: number, todayKey: DateKey, doneKeys: readonly DateKey[]): YearSummary {
  const counts = new Map<DateKey, number>();
  for (const key of doneKeys) counts.set(key, (counts.get(key) ?? 0) + 1);
  const max = Math.max(0, ...counts.values());
  const days: YearDay[] = [];
  for (let dateKey = `${year}-01-01`; dateKey <= `${year}-12-31`; dateKey = addDays(dateKey, 1)) {
    const count = counts.get(dateKey) ?? 0;
    days.push({ dateKey, count, level: (count === 0 ? 0 : Math.ceil((count / max) * 4)) as YearDay["level"] });
  }
  const months = Array.from({ length: 12 }, (_, index) => {
    const own = days.filter((day) => Number(day.dateKey.slice(5, 7)) === index + 1);
    return {
      month: index + 1,
      total: own.reduce((sum, day) => sum + day.count, 0),
      activeDays: own.filter((day) => day.count > 0).length,
    };
  });
  return {
    year, todayKey, days, months,
    total: months.reduce((sum, month) => sum + month.total, 0),
    activeDays: months.reduce((sum, month) => sum + month.activeDays, 0),
  };
}
