"use client";

import Link from "next/link";
import { useRef } from "react";
import type { KeyboardEvent } from "react";
import type { NavItem } from "./types";
import { BrandMark } from "./BrandMark";
import { IconCalendar, IconMenu } from "./icons";

const navigationLabels: Record<string, string> = {
  "/": "Inicio",
  "/routines": "Rutinas",
  "/daily": "Día",
  "/weekly": "Semanal",
  "/history": "Histórico",
};

type AppNavigationProps = {
  items: NavItem[];
  profile?: { name: string; detail?: string; initials?: string };
  onSignOut?: () => void;
};

export function AppNavigation({
  items,
  profile,
  onSignOut,
}: AppNavigationProps) {
  const navigation = items.some((item) => item.label === "Eventos")
    ? items
    : [
        ...items,
        {
          label: "Eventos",
          href: "/events",
          icon: <IconCalendar className="size-5" />,
        },
      ];
  const mobileNavRef = useRef<HTMLDetailsElement>(null);

  function handleMobileKeyDown(event: KeyboardEvent<HTMLDetailsElement>) {
    if (event.key === "Escape" && mobileNavRef.current?.open) {
      event.preventDefault();
      mobileNavRef.current.open = false;
      mobileNavRef.current.querySelector<HTMLElement>("summary")?.focus();
    }
  }

  return (
    <>
      <div className="app-rail hidden lg:flex" role="complementary" aria-label="Accesos rápidos">
        <BrandMark href="/" />
        <RailLinks items={navigation} />
        <button
          type="button"
          className="rail-signout"
          onClick={onSignOut}
          aria-label="Cerrar sesión"
          title="Cerrar sesión"
        >
          <SignOutIcon />
        </button>
        <svg
          className="rail-edge"
          viewBox="0 0 20 1000"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M1 0 C14 170 6 300 11 500 C17 690 4 800 10 850 C14 920 8 960 14 1000"
            fill="none"
            stroke="var(--line-strong)"
            strokeWidth="1.25"
          />
        </svg>
      </div>

      <aside className="app-sidebar hidden lg:flex">
        <div className="sidebar-heading">
          <p className="ui-label">Espacio</p>
          <span className="sidebar-status" aria-label="Espacio personal">
            Personal
          </span>
        </div>
        <NavLinks items={navigation} />
        <svg className="sidebar-doodle" viewBox="0 0 180 72" fill="none" aria-hidden="true">
          <path
            d="M5 57c20-5 24-32 43-31 16 1 11 31 27 32 17 2 16-39 34-40 16-1 14 30 31 31 13 1 20-10 35-12"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeDasharray="2 5"
          />
          <circle cx="49" cy="25" r="3" stroke="currentColor" />
          <circle cx="109" cy="18" r="3" stroke="currentColor" />
        </svg>
        <div className="sidebar-profile">
          <span className="profile-avatar" aria-hidden="true">
            {profile?.initials ?? profile?.name?.slice(0, 1).toUpperCase() ?? "T"}
          </span>
          <span className="profile-copy">
            <span className="profile-name">{profile?.name || "Tu espacio"}</span>
            {profile?.detail && <span className="profile-detail">{profile.detail}</span>}
          </span>
          <button
            type="button"
            onClick={onSignOut}
            className="sidebar-signout"
            aria-label="Cerrar sesión"
            title="Cerrar sesión"
          >
            <SignOutIcon />
          </button>
        </div>
      </aside>

      <details
        ref={mobileNavRef}
        onKeyDown={handleMobileKeyDown}
        className="mobile-navigation lg:hidden"
      >
        <summary aria-label="Abrir navegación" className="mobile-nav-summary">
          <span className="mobile-brand" aria-hidden="true">
            <span className="brand-symbol">
              <svg viewBox="0 0 24 24" fill="none">
                <path d="M12 3.5v17M3.5 12h17M6 6l12 12M18 6 6 18" stroke="currentColor" strokeLinecap="round" strokeWidth="1.65" />
                <circle cx="12" cy="12" r="3.1" fill="currentColor" />
              </svg>
            </span>
            <span className="brand-word">Taskit</span>
          </span>
          <span className="mobile-menu-button" aria-hidden="true">
            <IconMenu className="size-5" />
          </span>
        </summary>
        <div className="mobile-nav-drawer">
          <p className="ui-label mobile-drawer-label">Espacio</p>
          <NavLinks items={navigation} />
          {profile?.name && (
            <p className="mobile-profile-name">{profile.name}</p>
          )}
          <button
            type="button"
            onClick={onSignOut}
            className="mobile-signout"
          >
            <SignOutIcon />
            Cerrar sesión
          </button>
        </div>
      </details>
    </>
  );
}

function NavLinks({ items }: { items: NavItem[] }) {
  return (
    <nav className="nav-links" aria-label="Navegación principal">
      {items.map((item) => (
        <Link
          key={item.label}
          href={item.href}
          aria-current={item.active ? "page" : undefined}
          className="nav-link"
        >
          <span className="nav-link-icon" aria-hidden="true">{item.icon}</span>
          <span className="nav-link-label">{navigationLabels[item.href] ?? item.label}</span>
          {item.badge && <span className="nav-link-badge">{item.badge}</span>}
        </Link>
      ))}
    </nav>
  );
}

function RailLinks({ items }: { items: NavItem[] }) {
  return (
    <nav className="rail-links" aria-label="Módulos">
      {items.map((item) => (
        <Link
          key={item.label}
          href={item.href}
          aria-label={navigationLabels[item.href] ?? item.label}
          aria-current={item.active ? "page" : undefined}
          title={navigationLabels[item.href] ?? item.label}
          className="rail-link"
          data-tooltip={navigationLabels[item.href] ?? item.label}
        >
          {item.icon}
        </Link>
      ))}
    </nav>
  );
}

function SignOutIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M10 4H5.5A1.5 1.5 0 0 0 4 5.5v13A1.5 1.5 0 0 0 5.5 20H10M14 8l4 4-4 4m4-4H9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
