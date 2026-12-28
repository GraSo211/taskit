import { changeBreaks, useBreaks } from "@/components/focus/break-settings";
import { BREAK_MINUTES, LONG_BREAK_EVERY } from "@/lib/focus-breaks";

export function BreakSettings() {
  const { minutes, longMinutes, longEvery, auto } = useBreaks();
  return <details className="fo-breaks">
    <summary><strong>Descansos</strong><span>{minutes} min{longEvery > 0 && `, y ${longMinutes} cada ${longEvery} enfoques`}</span></summary>
    <div className="fo-breaks-fields">
      <Minutes label="Descanso" value={minutes} onChange={(value) => changeBreaks({ minutes: value })} />
      <label>Descanso largo
        <select className="ui-field" value={longEvery} onChange={(event) => changeBreaks({ longEvery: Number(event.target.value) })}>
          <option value={0}>Nunca</option>
          {LONG_BREAK_EVERY.map((every) => <option key={every} value={every}>Cada {every}</option>)}
        </select>
      </label>
      {longEvery > 0 && <Minutes label="Duración del largo" value={longMinutes} onChange={(value) => changeBreaks({ longMinutes: value })} />}
      <label className="fo-auto">Empezar el descanso automáticamente
        <input type="checkbox" role="switch" checked={auto} onChange={(event) => changeBreaks({ auto: event.target.checked })} />
      </label>
    </div>
  </details>;
}

function Minutes({ label, value, onChange }: { label: string; value: number; onChange: (minutes: number) => void }) {
  return <label>{label}
    <select className="ui-field" value={value} onChange={(event) => onChange(Number(event.target.value))}>
      {BREAK_MINUTES.map((minutes) => <option key={minutes} value={minutes}>{minutes} min</option>)}
    </select>
  </label>;
}
