import type { FormEvent, ReactNode } from "react";
import Link from "next/link";
import { BrandMark } from "./BrandMark";

type AuthFrameProps = {
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
};

export function AuthFrame({
  title,
  description,
  children,
  footer,
  onSubmit,
}: AuthFrameProps) {
  return (
    <main className="auth-frame vw-auth-frame">
      <aside className="auth-story vw-auth-story" aria-label="La idea de Taskit">
        <BrandMark href="/inicio" />
        <div className="auth-story-copy">
          <p>Un paso cada día</p>
          <h2>Tu espacio para avanzar.</h2>
          <span>
            Menos ruido para tus días. Más sitio para lo que quieres cuidar.
          </span>
        </div>
        <p className="auth-story-foot">A tu ritmo. Sin hacerlo todo hoy.</p>
      </aside>

      <section className="auth-content vw-auth-content" aria-labelledby="auth-title">
        <div className="auth-panel vw-auth-panel">
          <div className="inline-flex lg:hidden">
            <BrandMark href="/inicio" />
          </div>
          <div className="auth-intro">
            <p className="auth-kicker">Tu espacio Taskit</p>
            <h1 id="auth-title">{title}</h1>
            {description && <p className="auth-description">{description}</p>}
          </div>
          <form className="auth-form" onSubmit={onSubmit}>
            {children}
          </form>
          {footer && <div className="auth-footer">{footer}</div>}
          <Link className="auth-back" href="/inicio">
            <span aria-hidden="true">←</span> Volver a Taskit
          </Link>
        </div>
      </section>
    </main>
  );
}
