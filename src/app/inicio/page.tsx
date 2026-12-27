import Link from "next/link";
import { BrandMark } from "@/components/BrandMark";
import { LandingCalendar, LandingColors, LandingHero, LandingNote, LandingTimer } from "./LandingDemos";
import "./landing.css";

export default function LandingPage() {
  return <main className="ld">
    <LandingHero header={<header className="ld-header">
      <BrandMark href="/inicio" />
      <Link className="ld-login" href="/sign-in">Iniciar sesión</Link>
    </header>} />

    <section className="ld-row" aria-labelledby="ld-calendar">
      <div className="ld-copy">
        <h2 id="ld-calendar">Un mes que cuelga de la pared</h2>
        <p>Tareas, eventos y pagos pegados en su día. Al pasar de mes, la hoja se arranca.</p>
      </div>
      <LandingCalendar />
    </section>

    <section className="ld-row ld-flip" aria-labelledby="ld-timer">
      <div className="ld-copy">
        <h2 id="ld-timer">Gira la perilla y concéntrate</h2>
        <p>Elige un rato, elige en qué, y el tiempo queda sumado a tu día. Prueba a girarla.</p>
      </div>
      <LandingTimer />
    </section>

    <section className="ld-row" aria-labelledby="ld-notes">
      <div className="ld-copy">
        <h2 id="ld-notes">Un corcho para lo que no es una tarea</h2>
        <p>Ideas, datos y listas en papelitos de colores. Cuando una nota pide acción, pasa a tarea.</p>
      </div>
      <LandingNote />
    </section>

    <section className="ld-colors" aria-labelledby="ld-colors">
      <h2 id="ld-colors">Hazlo tuyo</h2>
      <p>Siete colores, de día o de noche. Toca uno y mira cómo cambia todo.</p>
      <LandingColors />
      <Link className="ui-button ld-cta" href="/sign-in">Crear mi espacio</Link>
    </section>

    <footer className="ld-footer"><BrandMark href="/inicio" /><p>Un paso cada día.</p></footer>
  </main>;
}
