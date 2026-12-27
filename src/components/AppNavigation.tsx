"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import type { ComponentType, KeyboardEvent, SVGProps } from "react";
import { AppearanceButton } from "./appearance/AppearancePanel";
import { BrandMark, BrandSymbol } from "./BrandMark";
import { FocusPill } from "./focus/FocusPill";
import {
  IconBook, IconCalendar, IconFlag, IconGrid, IconHistory, IconHome, IconMenu, IconNote, IconRepeat,
  IconSettings, IconTarget, IconTimer, IconWallet,
} from "./icons";

type Place = { label: string; href: string; icon: ComponentType<SVGProps<SVGSVGElement>> };

const today: Place = { label: "Hoy", href: "/", icon: IconHome };
const calendar: Place = { label: "Calendario", href: "/calendar", icon: IconCalendar };
const notes: Place = { label: "Notas", href: "/notas", icon: IconNote };
const focus: Place = { label: "Enfoque", href: "/enfoque", icon: IconTimer };

const groups: Array<{ label: string; places: Place[] }> = [
  { label: "Planificar", places: [
    today,
    calendar,
    { label: "Semana", href: "/weekly", icon: IconBook },
    { label: "Rutinas", href: "/daily", icon: IconRepeat },
  ] },
  { label: "Tu espacio", places: [
    notes,
    focus,
    { label: "Proyectos", href: "/projects", icon: IconTarget },
    { label: "Eventos", href: "/events", icon: IconFlag },
    { label: "Pagos", href: "/pagos", icon: IconWallet },
  ] },
  { label: "Mirar atrás", places: [
    { label: "Año", href: "/year", icon: IconGrid },
    { label: "Historial", href: "/history", icon: IconHistory },
  ] },
];
const settings: Place = { label: "Avisos", href: "/settings/notifications", icon: IconSettings };

/** The places used every day; the rest stays one tap further, under "Más". */
const tabs = [today, calendar, notes, focus];

const isCurrent = (pathname: string, href: string) => href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

type AppNavigationProps = { profile?: { name: string }; onSignOut?: () => void };

export function AppNavigation({ profile, onSignOut }: AppNavigationProps) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const mobileNavRef = useRef<HTMLDetailsElement>(null);

  // Following a link to the current page does not remount this, so close by hand.
  function closeDrawer() {
    if (mobileNavRef.current) mobileNavRef.current.open = false;
  }

  function handleMobileKeyDown(event: KeyboardEvent<HTMLDetailsElement>) {
    if (event.key === "Escape" && mobileNavRef.current?.open) {
      event.preventDefault();
      mobileNavRef.current.open = false;
      mobileNavRef.current.querySelector<HTMLElement>("summary")?.focus();
    }
  }

  return (
    <>
      <aside className="app-sidebar hidden lg:flex">
        <div className="sidebar-brand"><BrandMark href="/" /></div>
        <NavLinks pathname={pathname} />
        <div className="sidebar-foot">
          <FocusPill />
          <AppearanceButton label />
          <NavLink place={settings} pathname={pathname} />
          <div className="sidebar-profile">
            <span className="profile-avatar" aria-hidden="true">{profile?.name?.slice(0, 1).toUpperCase() || "T"}</span>
            <span className="profile-name">{profile?.name || "Tu espacio"}</span>
            <button type="button" onClick={onSignOut} className="sidebar-signout" aria-label="Cerrar sesión" title="Cerrar sesión">
              <SignOutIcon />
            </button>
          </div>
        </div>
      </aside>

      <div className="mobile-bar lg:hidden">
        <details
          ref={mobileNavRef}
          onKeyDown={handleMobileKeyDown}
          onToggle={(event) => setDrawerOpen(event.currentTarget.open)}
          className="mobile-navigation"
        >
          <summary aria-label="Abrir navegación" className="mobile-nav-summary">
            <BrandSymbol />
            <span className="brand-word" aria-hidden="true">Taskit</span>
          </summary>
          <div className="mobile-nav-drawer">
            <NavLinks pathname={pathname} onNavigate={closeDrawer} />
            <div className="mobile-nav-foot">
              <NavLink place={settings} pathname={pathname} onNavigate={closeDrawer} />
              <button type="button" onClick={onSignOut} className="nav-link mobile-signout">
                <span className="nav-link-icon" aria-hidden="true"><SignOutIcon /></span>
                Cerrar sesión
              </button>
            </div>
          </div>
        </details>
        <FocusPill />
        <AppearanceButton />
      </div>

      <nav className="tab-bar lg:hidden" aria-label="Accesos rápidos">
        {tabs.map(({ label, href, icon: Icon }) => (
          <Link key={href} href={href} onClick={closeDrawer} aria-current={isCurrent(pathname, href) && !drawerOpen ? "page" : undefined}>
            <span aria-hidden="true"><Icon className="size-5" /></span>
            {label}
          </Link>
        ))}
        <button
          type="button"
          aria-expanded={drawerOpen}
          onClick={() => { if (mobileNavRef.current) mobileNavRef.current.open = !drawerOpen; }}
        >
          <span aria-hidden="true"><IconMenu className="size-5" /></span>
          Más
        </button>
      </nav>
    </>
  );
}

function NavLinks({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  return (
    <nav className="nav-links" aria-label="Navegación principal">
      {groups.map((group) => (
        <div key={group.label} className="nav-group">
          <p>{group.label}</p>
          {group.places.map((place) => <NavLink key={place.href} place={place} pathname={pathname} onNavigate={onNavigate} />)}
        </div>
      ))}
    </nav>
  );
}

function NavLink({ place: { label, href, icon: Icon }, pathname, onNavigate }: { place: Place; pathname: string; onNavigate?: () => void }) {
  return (
    <Link href={href} onClick={onNavigate} aria-current={isCurrent(pathname, href) ? "page" : undefined} className="nav-link">
      <span className="nav-link-icon" aria-hidden="true"><Icon /></span>
      <span className="nav-link-label">{label}</span>
    </Link>
  );
}

function SignOutIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M10 4H5.5A1.5 1.5 0 0 0 4 5.5v13A1.5 1.5 0 0 0 5.5 20H10M14 8l4 4-4 4m4-4H9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
