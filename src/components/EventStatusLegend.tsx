export function EventStatusLegend() {
  return <div className="mt-5 flex flex-wrap gap-x-4 gap-y-2 text-xs text-[color:var(--text-secondary)]" aria-label="Estados de los días">
    <span className="inline-flex items-center gap-2"><i className="grid size-5 place-items-center rounded-[.3rem] bg-[color:var(--surface-raised)] font-semibold not-italic text-[color:var(--warm)]">•</i>Pendiente</span>
    <span className="inline-flex items-center gap-2"><i className="grid size-5 place-items-center rounded-[.3rem] bg-[color:var(--accent)] font-semibold not-italic text-[color:var(--canvas)]">✓</i>Completado</span>
    <span className="inline-flex items-center gap-2"><i className="grid size-5 place-items-center rounded-[.3rem] border border-[color:var(--danger)] font-semibold not-italic text-[color:var(--danger)]">!</i>Fallo</span>
    <span className="inline-flex items-center gap-2"><i className="grid size-5 place-items-center rounded-[.3rem] border border-dashed border-[color:var(--line-strong)] font-semibold not-italic text-[color:var(--text-muted)]">×</i>Bloqueado</span>
  </div>;
}
