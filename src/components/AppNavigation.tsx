"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { AppearanceButton } from "./appearance/AppearancePanel";
import { BrandMark, BrandSymbol } from "./BrandMark";
import { FocusPill } from "./focus/FocusPill";
import { IconMenu, IconSearch } from "./icons";
import { PLACE_GROUPS, SETTINGS_PLACE, TAB_PLACES, type Place } from "./places";
import { SearchPalette } from "./search/SearchPalette";

const isCurrent = (pathname: string, href: string) => href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

type AppNavigationProps = { profile?: { name: string }; onSignOut?: () => void };

export function AppNavigation({ profile, onSignOut }: AppNavigationProps) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searching, setSearching] = useState(false);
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
        <button type="button" className="nav-link sp-open" aria-haspopup="dialog" aria-keyshortcuts="/ Control+K Meta+K" onClick={() => setSearching(true)}>
          <span className="nav-link-icon" aria-hidden="true"><IconSearch /></span>
          <span className="nav-link-label">Buscar</span>
          <kbd aria-hidden="true">/</kbd>
        </button>
        <NavLinks pathname={pathname} />
        <div className="sidebar-foot">
          <FocusPill />
          <AppearanceButton label />
          <NavLink place={SETTINGS_PLACE} pathname={pathname} />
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
              <NavLink place={SETTINGS_PLACE} pathname={pathname} onNavigate={closeDrawer} />
              <button type="button" onClick={onSignOut} className="nav-link mobile-signout">
                <span className="nav-link-icon" aria-hidden="true"><SignOutIcon /></span>
                Cerrar sesión
              </button>
            </div>
          </div>
        </details>
        <FocusPill />
        <button type="button" className="ap-open-icon" aria-haspopup="dialog" aria-label="Buscar" onClick={() => { closeDrawer(); setSearching(true); }}>
          <IconSearch aria-hidden="true" />
        </button>
        <AppearanceButton />
      </div>

      <nav className="tab-bar lg:hidden" aria-label="Accesos rápidos">
        {TAB_PLACES.map(({ label, href, icon: Icon }) => (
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
      <SearchPalette open={searching} onOpenChange={setSearching} />
    </>
  );
}

function NavLinks({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  return (
    <nav className="nav-links" aria-label="Navegación principal">
      {PLACE_GROUPS.map((group) => (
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
