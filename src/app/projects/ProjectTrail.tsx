import { IconCheck, IconFlag } from "@/components/icons";
import type { SubtaskTreeNode } from "@/lib/subtask-logic";
import { trailHeight, trailOf } from "@/lib/trail";

const LINE = Array.from({ length: 61 }, (_, index) => `${index ? "L" : "M"}${(index / 60) * 100} ${trailHeight(index / 60).toFixed(2)}`).join("");

/** The project as a path uphill, with a stop for each step and a flag at the top. */
export function ProjectTrail({ subtasks }: { subtasks: SubtaskTreeNode[] }) {
  const { done, total, next, dots } = trailOf(subtasks);
  const share = total ? (done / total) * 100 : 0;
  const complete = total > 0 && done === total;
  return <div className="ui-card pt">
    <div className="pt-head">
      <p><strong>{done}</strong> de {total} {total === 1 ? "tarea" : "tareas"}</p>
      <p>{complete ? "Llegaste a la cima." : next ? <>Lo que sigue: <b>{next}</b></> : "Añade el primer paso para trazar el camino."}</p>
    </div>
    <div className="pt-hill" data-complete={complete} role="progressbar" aria-label="Tareas completadas" aria-valuenow={Math.round(share)} aria-valuemin={0} aria-valuemax={100}>
      <div className="pt-path">
        {/* The same drawing twice: the one on top is cut where the progress ends. */}
        {["", "pt-done"].map((name) => <svg key={name} className={name} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"
          style={name ? { clipPath: `inset(-20px ${complete ? "-60px" : `${100 - share}%`} 0 -60px)` } : undefined}>
          <path className="pt-ground" d={`${LINE}H120V100H-20V${trailHeight(0)}Z`} /><path className="pt-line" d={LINE} />
        </svg>)}
        {dots.map((dot, index) => index < dots.length - 1 && <i key={index} data-done={dot.done} style={{ left: `${dot.left}%`, top: `${dot.top}%` }}>{dot.done && <IconCheck />}</i>)}
        <span className="pt-flag" style={{ top: `${trailHeight(1)}%` }}><IconFlag /></span>
      </div>
    </div>
  </div>;
}
