import type { FormEvent, ReactNode } from "react";
import Link from "next/link";
import { BrandMark } from "./BrandMark";
import { Scene } from "./scene/Scene";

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
      <aside className="auth-story" aria-label="La idea de Taskit">
        <div className="auth-scene"><Scene scene="pradera" phase="tarde" done={7} total={9} /></div>
        <BrandMark href="/inicio" />
        <div className="auth-story-copy">
          <h2>Un paso cada día.</h2>
          <span>
            Menos ruido para tus días. Más sitio para lo que quieres cuidar.
          </span>
        </div>
      </aside>

      <section className="auth-content vw-auth-content" aria-labelledby="auth-title">
        <div className="auth-panel vw-auth-panel">
          <div className="inline-flex lg:hidden">
            <BrandMark href="/inicio" />
          </div>
          <div className="auth-intro">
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
