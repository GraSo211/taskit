type ProgressWidgetProps = {
  label: string;
  /** What to say when there is nothing to measure. */
  empty?: string | false;
  progress: { completed: number; target: number; percentage: number; isComplete: boolean };
};

export function ProgressWidget({ label, progress, empty }: ProgressWidgetProps) {
  const percentage = Math.max(0, Math.min(100, progress.percentage));
  return <article className="ui-card kb-widget kb-progress-widget">
    <div className="kb-gauge" role="img" aria-label={empty ? `${label}: ${empty}` : `${label}: ${percentage}% completado`}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle className="kb-gauge-track" cx="50" cy="50" r="43" />
        <circle className="kb-gauge-value" cx="50" cy="50" r="43" style={{ strokeDasharray: `${(percentage / 100) * 270} 270` }} />
      </svg>
      <strong>{percentage}%</strong>
    </div>
    <div className="kb-gauge-copy"><p className="ui-label">{label}</p>{empty ? <span>{empty}</span> : <><strong>{progress.completed}<span>/{progress.target}</span></strong><span>completado</span></>}</div>
  </article>;
}
