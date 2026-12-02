import Link from "next/link";
import AnimatedContent from "@/components/reactbits/AnimatedContent/AnimatedContent";
import { BrandMark } from "@/components/BrandMark";
import CountUp from "@/components/reactbits/CountUp/CountUp";
import { HeroAtmosphere } from "@/components/HeroAtmosphere";
import Magnet from "@/components/reactbits/Magnet/Magnet";
import ShinyText from "@/components/reactbits/ShinyText/ShinyText";
import SplitText from "@/components/reactbits/SplitText/SplitText";
import SpotlightCard from "@/components/reactbits/SpotlightCard/SpotlightCard";
import "@/app/views.css";

const benefits = [
  {
    number: "01",
    title: "El día, sin ruido",
    copy: "Una vista clara de lo que toca ahora. Lo demás puede esperar.",
  },
  {
    number: "02",
    title: "Ritmos que se sostienen",
    copy: "Convierte una intención pequeña en algo que vuelve a ocurrir.",
  },
  {
    number: "03",
    title: "Progreso con perspectiva",
    copy: "Mira el camino recorrido sin convertir cada día en un examen.",
  },
];

export default function LandingPage() {
  return (
    <main className="landing-page vw-landing">
      <header className="landing-header">
        <div className="landing-header-inner">
          <BrandMark href="/inicio" />
          <nav aria-label="Acceso a tu cuenta">
            <Link className="landing-login" href="/sign-in">
              Iniciar sesión
            </Link>
          </nav>
        </div>
      </header>

      <section className="landing-hero" aria-label="Presentación de Taskit">
        <HeroAtmosphere />
        <div className="hero-copy">
          <p className="hero-eyebrow">
            <span className="eyebrow-mark" aria-hidden="true" />
            <ShinyText
              text="Tareas que encuentran su ritmo"
              color="#7B93FF"
              shineColor="#F5F7FA"
              speed={5}
              trigger="view"
              className="hero-shine"
            />
          </p>
          <SplitText
            text="Un paso cada día."
            tag="h1"
            splitType="words"
            trigger="load"
            delay={75}
            duration={0.9}
            effect="rise"
            className="hero-title"
          />
          <p className="hero-description">
            Haz espacio para lo que importa. Taskit te ayuda a convertir tus
            intenciones en rutinas claras, sin perder de vista el día que tienes
            delante.
          </p>
          <div className="hero-actions">
            <Magnet
              padding={60}
              magnetStrength={5}
              maxOffset={7}
              wrapperClassName="hero-magnet"
            >
              <Link className="button-primary hero-cta" href="/sign-in">
                Empieza con calma
                <span aria-hidden="true">↗</span>
              </Link>
            </Magnet>
            <span className="hero-note">Tu espacio, a tu manera.</span>
          </div>
          <p className="hero-proof">
            <span className="proof-number">
              <CountUp
                to={1}
                duration={1.2}
                trigger="view"
                className="proof-count"
              />
            </span>
            <span>paso pequeño también cuenta.</span>
          </p>
        </div>

        <div className="hero-visual" aria-hidden="true">
          <div className="visual-orbit orbit-one" aria-hidden="true" />
          <div className="visual-orbit orbit-two" aria-hidden="true" />
            <div className="day-card ui-card">
              <div className="day-card-top">
                <span className="day-overline">TU MARTES, CON ESPACIO</span>
                <span className="ui-chip ui-chip-accent">Hoy</span>
            </div>
            <p className="day-date">Hoy, a tu ritmo</p>
            <div className="day-progress">
              <div>
                <span>Un día con intención</span>
                <span>2 de 3</span>
              </div>
              <div className="progress-line" aria-hidden="true">
                <span />
              </div>
            </div>
            <ul className="day-tasks">
              <li className="day-task is-done">
                <span className="task-check" aria-hidden="true">✓</span>
                <span>Un momento para mí <small className="ui-chip ui-chip-success">Hecho</small></span>
                <span className="task-time">08:30</span>
              </li>
              <li className="day-task is-done">
                <span className="task-check" aria-hidden="true">✓</span>
                <span>Dar un paseo <small className="ui-chip ui-chip-success">Hecho</small></span>
                <span className="task-time">12:15</span>
              </li>
              <li className="day-task">
                <span className="task-check" aria-hidden="true" />
                <span>Leer unas páginas <small className="ui-chip ui-chip-warm">Pendiente</small></span>
                <span className="task-time">20:00</span>
              </li>
            </ul>
            <div className="day-card-foot">
              <span className="foot-spark" aria-hidden="true">✳</span>
              <span>Lo importante no tiene que ser mucho.</span>
            </div>
          </div>
          <p className="visual-caption">
            Un lugar tranquilo para volver a empezar.
          </p>
        </div>
      </section>

      <AnimatedContent
        trigger="scroll"
        distance={22}
        duration={0.7}
        className="marketing-reveal"
      >
        <section className="landing-principles" aria-label="La idea de Taskit">
          <p>Menos presión.</p>
          <span aria-hidden="true">·</span>
          <p>Más continuidad.</p>
          <span aria-hidden="true">·</span>
          <p>Un día a la vez.</p>
        </section>
      </AnimatedContent>

      <section className="landing-benefits" aria-labelledby="benefits-title">
        <AnimatedContent
          trigger="scroll"
          distance={24}
          duration={0.7}
          className="marketing-reveal"
        >
          <div className="section-intro">
            <p className="section-kicker">Una forma más amable de avanzar</p>
            <h2 id="benefits-title">
              Lo pequeño también
              <br className="desktop-break" /> cambia las cosas.
            </h2>
            <p className="section-description">
              No hace falta tenerlo todo resuelto. Basta con encontrar el
              siguiente paso.
            </p>
          </div>
        </AnimatedContent>

        <div className="benefit-grid">
          {benefits.map((benefit, index) => (
            <AnimatedContent
              key={benefit.number}
              trigger="scroll"
              distance={20}
              delay={index * 0.08}
              duration={0.65}
              className="marketing-reveal"
            >
              <SpotlightCard
                className="benefit-card"
                 spotlightColor="#4163FF"
                intensity={0.12}
                borderGlow={0.25}
                spotlightSize={280}
                proximity={50}
              >
                <span className="benefit-number">{benefit.number}</span>
                <h3>{benefit.title}</h3>
                <p>{benefit.copy}</p>
                <span className="benefit-rule" aria-hidden="true" />
              </SpotlightCard>
            </AnimatedContent>
          ))}
        </div>
      </section>

      <AnimatedContent
        trigger="scroll"
        distance={24}
        duration={0.7}
        className="marketing-reveal"
      >
        <section className="landing-last-call" aria-labelledby="last-call-title">
          <div className="last-call-glow" aria-hidden="true" />
          <p className="section-kicker">Empieza donde estás</p>
          <h2 id="last-call-title">Un paso es suficiente.</h2>
          <p>Haz que tus días se parezcan un poco más a lo que quieres.</p>
          <Magnet
            padding={60}
            magnetStrength={5}
            maxOffset={7}
            wrapperClassName="hero-magnet"
          >
            <Link className="button-primary" href="/sign-in">
              Crear mi espacio <span aria-hidden="true">↗</span>
            </Link>
          </Magnet>
        </section>
      </AnimatedContent>

      <footer className="landing-footer">
        <BrandMark href="/inicio" />
        <p>Un paso cada día.</p>
      </footer>
    </main>
  );
}
