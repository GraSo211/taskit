export function EventStatusLegend() {
  return <div className="vw-event-legend" role="list" aria-label="Estados de los días">
    <span className="ui-chip vw-legend-pending" role="listitem">Pendiente</span>
    <span className="ui-chip vw-legend-completed" role="listitem">Completado</span>
    <span className="ui-chip vw-legend-failed" role="listitem">Fallido</span>
    <span className="ui-chip vw-legend-blocked" role="listitem">Bloqueado</span>
  </div>;
}
