type ProgressWidgetProps = {
  label: string;
  progress: { completed: number; target: number; percentage: number; isComplete: boolean };
};

export function ProgressWidget({ label, progress }: ProgressWidgetProps) {
  const percentage = Math.max(0, Math.min(100, progress.percentage));
  return <article className="ui-card kb-widget kb-progress-widget">
    <div className="kb-gauge" role="img" aria-label={`${label}: ${percentage}% completado`}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle className="kb-gauge-track" cx="50" cy="50" r="43" />
        <circle className="kb-gauge-value" cx="50" cy="50" r="43" style={{ strokeDasharray: `${(percentage / 100) * 270} 270` }} />
      </svg>
      <strong>{percentage}%</strong>
    </div>
    <div className="kb-gauge-copy"><p className="ui-label">{label}</p><strong>{progress.completed}<span>/{progress.target}</span></strong><span>completado</span></div>
  </article>;
}
