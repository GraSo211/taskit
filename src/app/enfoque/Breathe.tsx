"use client";

import { useEffect, useState } from "react";

const STEPS = [{ label: "Inhala", seconds: 4 }, { label: "Sostén", seconds: 4 }, { label: "Exhala", seconds: 6 }];
const ROUNDS = 4;

/** Four slow breaths. The words carry the rhythm, so it also works without motion. */
export function Breathe() {
  const [step, setStep] = useState<number | null>(null);
  useEffect(() => {
    if (step === null) return;
    const timer = setTimeout(() => setStep(step + 1 < ROUNDS * STEPS.length ? step + 1 : null), STEPS[step % STEPS.length].seconds * 1000);
    return () => clearTimeout(timer);
  }, [step]);

  const current = step === null ? null : STEPS[step % STEPS.length];
  return <section className="bt fo-breathe" aria-labelledby="fo-breathe">
    <header className="bt-head"><h2 id="fo-breathe">Respirar</h2><p>{step === null ? "1 min" : `${Math.floor(step / STEPS.length) + 1} de ${ROUNDS}`}</p></header>
    <button type="button" className="br" data-step={current?.label ?? "Descanso"} aria-label={current ? "Parar de respirar" : "Empezar a respirar"} onClick={() => setStep(step === null ? 0 : null)}>
      <svg viewBox="-100 -100 200 200" aria-hidden="true">
        <g className="br-petals">{Array.from({ length: 8 }, (_, index) => <ellipse key={index} rx="25" ry="44" cy="-40" transform={`rotate(${index * 45})`} />)}</g>
      </svg>
      <span role="status">{current ? current.label : "Empezar"}</span>
    </button>
    <p className="fc-total">Inhala 4 segundos, sostén 4 y suelta en 6.</p>
  </section>;
}
