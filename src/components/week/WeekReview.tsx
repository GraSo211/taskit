import { Face } from "@/components/today/CheckinCard";
import { MOOD_LABELS } from "@/lib/personal-types";
import type { WeekReview as Review } from "@/lib/week-review";

const weekday = (dateKey: string, style: "narrow" | "long") =>
  new Intl.DateTimeFormat("es", { weekday: style }).format(new Date(`${dateKey}T12:00:00`));
const names = new Intl.ListFormat("es", { type: "conjunction" });

function duration(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours && `${hours} h`, rest && `${rest} min`].filter(Boolean).join(" ");
}

function changeText(change: number) {
  if (change === 0) return "igual";
  return `${Math.abs(change)} ${Math.abs(change) === 1 ? "punto" : "puntos"} ${change > 0 ? "más" : "menos"}`;
}

export function WeekReview({ review, todayKey }: { review: Review; todayKey: string }) {
  const over = review.days[6].dateKey < todayKey;
  const kept = review.kept.map((routine) => routine.title);
  const keptNames = kept.length > 3 ? [...kept.slice(0, 2), `${kept.length - 2} más`] : kept;
  const facts: Array<[string, string]> = [];
  if (review.best) facts.push(["Tu mejor día", weekday(review.best, "long")]);
  if (review.change !== null) facts.push(["Frente a la semana anterior", `${changeText(review.change)}${over ? "" : " hasta ayer"}`]);
  if (kept.length) facts.push(["Sin fallar", names.format(keptNames)]);
  if (review.hardest) facts.push(["La que más costó", `${review.hardest.title}, ${review.hardest.done} de ${review.hardest.total} días`]);
  if (review.minutes) facts.push(["Enfoque", duration(review.minutes)]);
  if (facts.length === 0) return null;

  return <section className="wr" aria-labelledby="wr-title">
    <h2 id="wr-title">{over ? "Así fue la semana" : "Así va la semana"}</h2>
    <ol className="wr-days">{review.days.map((day) => {
      const share = day.total ? Math.round((day.done / day.total) * 100) : 0;
      const ahead = day.dateKey > todayKey;
      return <li key={day.dateKey} data-ahead={ahead} data-best={day.dateKey === review.best}>
        <span className="wr-face">{day.mood && <Face mood={day.mood} />}</span>
        <span className="wr-bar" aria-hidden="true"><i style={{ height: ahead ? 0 : `${share}%` }} /></span>
        <span aria-hidden="true">{weekday(day.dateKey, "narrow")}</span>
        <span className="sr-only">{weekday(day.dateKey, "long")}: {ahead ? "por venir" : `${day.done} de ${day.total} hechas`}{day.mood ? `, ánimo ${MOOD_LABELS[day.mood - 1].toLowerCase()}` : ""}</span>
      </li>;
    })}</ol>
    <dl className="wr-facts">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
  </section>;
}
