import type { ReactNode } from "react";
import { AppearanceKeeper } from "./appearance/AppearancePanel";
import { NewDay } from "./NewDay";
import { OfflineReady } from "./OfflineReady";
import { AppNavigation } from "./AppNavigation";

type DashboardShellProps = {
  children: ReactNode;
  greeting?: string;
  userName?: string;
  heading?: string;
  description?: string;
  createLabel?: string;
  /** The page draws its own opening, so the shared header stays out of its way. */
  hideHeader?: boolean;
  onCreate?: () => void;
  onSignOut?: () => void;
};

export function DashboardShell({
  children,
  greeting = "Hola",
  userName = "",
  heading = "Un paso cada día",
  description,
  createLabel = "Nueva tarea",
  hideHeader = false,
  onCreate,
  onSignOut,
}: DashboardShellProps) {
  return (
    <div className="dashboard-layout flex min-h-screen flex-col lg:flex-row">
      <a className="skip-link" href="#main-content">
        Saltar al contenido
      </a>
      <AppNavigation onSignOut={onSignOut} profile={{ name: userName }} />
      <main id="main-content" tabIndex={-1} className="min-w-0 flex-1">
        <div className="dashboard-content mx-auto w-full">
          {!hideHeader && <header className="dashboard-page-header">
            <div className="dashboard-heading">
              <div className="min-w-0">
                <p className="dashboard-greeting">
                  {greeting}, {userName}
                </p>
                <h1 className="display-type dashboard-title">{heading}</h1>
                {description && <p className="dashboard-description">{description}</p>}
              </div>
              {onCreate && (
                <button type="button" onClick={onCreate} className="iris-button dashboard-create">
                  + {createLabel}
                </button>
              )}
            </div>
          </header>}
          {children}
        </div>
      </main>
      <AppearanceKeeper />
      <NewDay />
      <OfflineReady />
    </div>
  );
}
