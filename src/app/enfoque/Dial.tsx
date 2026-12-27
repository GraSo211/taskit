import type { KeyboardEvent, MouseEvent, PointerEvent } from "react";
import { formatClock, minutesAtAngle } from "@/lib/focus-timer";
import { FOCUS_MAX_MINUTES } from "@/lib/personal-types";

const CENTER = 200;
const at = (minute: number, radius: number) => {
  const angle = (minute * 6 - 90) * Math.PI / 180;
  return [(CENTER + radius * Math.cos(angle)).toFixed(2), (CENTER + radius * Math.sin(angle)).toFixed(2)];
};

function wedge(minutes: number, radius: number) {
  if (minutes <= 0) return "";
  if (minutes >= 60) return `M200 ${CENTER - radius}a${radius} ${radius} 0 1 1-.01 0Z`;
  const [x, y] = at(minutes, radius);
  return `M200 200V${CENTER - radius}A${radius} ${radius} 0 ${minutes > 30 ? 1 : 0} 1 ${x} ${y}Z`;
}

/** A kitchen timer: drag the knob, or use the arrow keys, to set the minutes. While it runs the wedge shrinks. */
export function Dial({ minutes, secondsLeft, onChange }: { minutes: number; secondsLeft: number | null; onChange: (minutes: number) => void }) {
  const running = secondsLeft !== null;
  const shown = running ? secondsLeft / 60 : minutes;

  function pointTo(event: MouseEvent<SVGSVGElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - box.left - box.width / 2;
    const y = event.clientY - box.top - box.height / 2;
    onChange(minutesAtAngle(Math.atan2(x, -y) * 180 / Math.PI, minutes));
  }
  function onKeyDown(event: KeyboardEvent<SVGSVGElement>) {
    const steps: Record<string, number> = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 5, PageDown: -5, Home: -60, End: 60 };
    if (!(event.key in steps)) return;
    event.preventDefault();
    onChange(Math.min(FOCUS_MAX_MINUTES, Math.max(1, minutes + steps[event.key])));
  }
  const control = running ? { role: "timer", "aria-label": "Tiempo restante" } : {
    role: "slider", tabIndex: 0, "aria-label": "Minutos de enfoque", "aria-valuemin": 1, "aria-valuemax": FOCUS_MAX_MINUTES, "aria-valuenow": minutes,
    "aria-valuetext": `${minutes} minutos`, onKeyDown,
    // A finger drags the grip only: anywhere else it may want to scroll the page, and a tap still sets the minutes.
    onClick: (event: MouseEvent<SVGSVGElement>) => pointTo(event),
    onPointerDown: (event: PointerEvent<SVGSVGElement>) => {
      if (event.pointerType === "touch" && !(event.target as Element).matches(".dial-hit")) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      pointTo(event);
    },
    onPointerMove: (event: PointerEvent<SVGSVGElement>) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) pointTo(event); },
  };

  return <svg className="dial" viewBox="0 0 400 400" data-running={running} {...control}>
    <circle className="dial-body" cx="200" cy="200" r="196" />
    <circle className="dial-rim" cx="200" cy="200" r="184" />
    <circle className="dial-face" cx="200" cy="200" r="172" />
    <path className="dial-wedge" d={wedge(shown, 124)} />
    <g className="dial-ticks">{Array.from({ length: 60 }, (_, minute) => {
      const [x1, y1] = at(minute, minute % 5 ? 136 : 132); const [x2, y2] = at(minute, 142);
      return <line key={minute} x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth={minute % 5 ? 1.5 : 3.5} />;
    })}</g>
    <g className="dial-numbers">{Array.from({ length: 12 }, (_, index) => { const [x, y] = at(index * 5, 157); return <text key={index} x={x} y={y}>{index * 5}</text>; })}</g>
    <g transform={`rotate(${shown * 6} 200 200)`}>
      <path className="dial-hand" d="M194 200V84a6 6 0 0 1 12 0v116Z" />
      {!running && <circle className="dial-grip" cx="200" cy="82" r="15" />}
    </g>
    <circle className="dial-knob-shade" cx="200" cy="205" r="72" />
    <circle className="dial-knob" cx="200" cy="200" r="72" />
    <circle className="dial-knob-ring" cx="200" cy="200" r="63" />
    <text className="dial-time" x="200" y={running ? 202 : 194}>{running ? formatClock(secondsLeft * 1000) : minutes}</text>
    {!running && <text className="dial-unit" x="200" y="228">min</text>}
    {!running && <circle className="dial-hit" cx="200" cy="82" r="46" transform={`rotate(${shown * 6} 200 200)`} />}
  </svg>;
}
