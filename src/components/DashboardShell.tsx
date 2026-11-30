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
  onCreate?: () => void;
  onSignOut?: () => void;
};

export function DashboardShell({
  children,
  navItems,
  greeting = "Buenos días",
  userName = "",
  heading = "Un paso cada día",
  description = "Pequeñas acciones, repetidas con calma, construyen la vida que quieres.",
  createLabel = "Nueva tarea",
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
        <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-10 sm:py-10 lg:px-16 lg:py-14">
          <header className="mb-12 sm:mb-20">
            <div className="dashboard-heading flex flex-wrap items-start justify-between gap-6">
              <div className="min-w-0">
                <p className="text-sm text-[color:var(--text-secondary)] sm:text-base">
                  {greeting}, {userName}
                </p>
                <h1 className="display-type dashboard-title mt-3 max-w-3xl text-[color:var(--text-primary)] sm:mt-4">
                  {heading}
                  <span className="text-[color:var(--accent)]">.</span>
                </h1>
              </div>
              {onCreate && (
                <button
                  type="button"
                  onClick={onCreate}
                  className="iris-button min-h-12 px-5 text-sm font-semibold uppercase tracking-[.08em]"
                >
                  + {createLabel}
                </button>
              )}
            </div>
            <p className="mt-5 max-w-xl text-base leading-7 text-[color:var(--text-secondary)] sm:mt-7 sm:text-lg sm:leading-8">
              {description}
            </p>
          </header>
          {children}
        </div>
      </main>
    </div>
  );
}
