import type { ReactNode } from "react";
import { AppNavigation } from "./AppNavigation";
import type { NavItem } from "./types";

type DashboardShellProps = {
  children: ReactNode;
  navItems: NavItem[];
  greeting?: string;
  userName?: string;
  heading?: string;
  description?: string;
  createLabel?: string;
  /** The page has its own primary action, so this one steps back. */
  quietCreate?: boolean;
  onCreate?: () => void;
  onSignOut?: () => void;
};

export function DashboardShell({
  children,
  navItems,
  greeting = "Hola",
  userName = "",
  heading = "Un paso cada día",
  description = "Pequeñas acciones, repetidas con calma, construyen la vida que quieres.",
  createLabel = "Nueva tarea",
  quietCreate = false,
  onCreate,
  onSignOut,
}: DashboardShellProps) {
  return (
    <div className="dashboard-layout flex min-h-screen flex-col lg:flex-row">
      <a className="skip-link" href="#main-content">
        Saltar al contenido
      </a>
      <AppNavigation
        items={navItems}
        onSignOut={onSignOut}
        profile={{ name: userName }}
      />
      <main id="main-content" tabIndex={-1} className="min-w-0 flex-1">
        <div className="dashboard-content mx-auto w-full px-6 py-7 sm:px-8 sm:py-9 xl:px-10">
          <header className="dashboard-page-header ui-enter">
            <div className={`dashboard-heading ${quietCreate ? "dashboard-heading-quiet" : ""} flex flex-wrap items-end justify-between gap-6`}>
              <div className="min-w-0">
                <p className="dashboard-greeting">
                  {greeting}, {userName}
                </p>
                <h1 className="display-type dashboard-title">
                  {heading}
                  <span className="text-[color:var(--accent-soft)]">.</span>
                </h1>
              </div>
              {onCreate && (
                <button
                  type="button"
                  onClick={onCreate}
                  className={quietCreate ? "ui-button-ghost" : "iris-button dashboard-create"}
                >
                  + {createLabel}
                </button>
              )}
            </div>
            <p className="dashboard-description">
              {description}
            </p>
          </header>
          {children}
        </div>
      </main>
    </div>
  );
}
