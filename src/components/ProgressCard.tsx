import CountUp from "@/components/reactbits/CountUp/CountUp";

type ProgressCardProps = {
  label: string;
  value: number;
  detail?: string;
  tone?: "sage" | "clay";
};

export function ProgressCard({
  label,
  value,
  detail,
  tone = "sage",
}: ProgressCardProps) {
  const safe = Math.max(0, Math.min(100, value));
  const accent = tone === "clay" ? "var(--accent)" : "var(--secondary)";

  return (
    <article className="rounded-[var(--radius-md)] border border-[color:var(--line)] bg-[color:var(--canvas-raised)] p-6 sm:p-8">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[.16em] text-[color:var(--text-muted)]">
            {label}
          </p>
          <p className="display-type mt-4 text-5xl text-[color:var(--text-primary)]">
            <CountUp to={safe} duration={1.2} suffix="%" />
          </p>
        </div>
        {detail && (
          <span className="text-base tabular-nums text-[color:var(--text-secondary)]">
            {detail}
          </span>
        )}
      </div>
      <div
        className="mt-7 h-1.5 overflow-hidden rounded-full bg-[color:var(--line)]"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={safe}
      >
        <div
          className="h-full rounded-full transition-[width] duration-700 motion-reduce:transition-none"
          style={{ width: `${safe}%`, backgroundColor: accent }}
        />
      </div>
    </article>
  );
}
