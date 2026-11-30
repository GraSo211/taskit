"use client";

import Link from "next/link";
import { useRef } from "react";
import type { KeyboardEvent } from "react";
import type { NavItem } from "./types";
import { BrandMark } from "./BrandMark";
import { IconCalendar, IconMenu } from "./icons";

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
      <aside className="app-sidebar hidden w-64 shrink-0 px-8 py-9 lg:flex lg:flex-col">
        <BrandMark />
        <NavLinks items={navigation} />
        <div className="mt-auto space-y-3 border-t border-white/10 pt-5">
          <p className="truncate text-sm text-[color:var(--text-secondary)]">{profile?.name}</p>
          <button
            type="button"
            onClick={onSignOut}
            className="ghost-link min-h-11 text-sm underline underline-offset-4"
          >
            Cerrar sesión
          </button>
        </div>
      </aside>

      <details
        ref={mobileNavRef}
        onKeyDown={handleMobileKeyDown}
        className="mobile-navigation px-4 py-4 lg:hidden"
      >
        <summary
          aria-label="Abrir navegación"
          className="flex min-h-11 cursor-pointer list-none items-center justify-between"
        >
          <span className="flex items-center gap-3" aria-hidden="true">
            <span className="brand-symbol">
              <svg viewBox="0 0 24 24" fill="none">
                <path
                  d="M12 3.5v17M3.5 12h17M6 6l12 12M18 6 6 18"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeWidth="1.65"
                />
                <circle cx="12" cy="12" r="3.1" fill="currentColor" />
              </svg>
            </span>
            <span className="brand-word">Taskit</span>
          </span>
          <span className="flex items-center gap-2">
            <span className="sr-only">Abrir o cerrar menú</span>
            <IconMenu className="size-6 text-[color:var(--text-secondary)]" />
          </span>
        </summary>
        <div className="pt-5">
          <NavLinks items={navigation} />
          {profile?.name && (
            <p className="truncate px-2 pt-4 text-sm text-[color:var(--text-secondary)]">
              {profile.name}
            </p>
          )}
          <button
            type="button"
            onClick={onSignOut}
            className="ghost-link mt-2 min-h-11 px-2 text-sm underline underline-offset-4"
          >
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
          className="flex min-h-11 items-center gap-3 px-2 text-base tracking-[.025em]"
        >
          {item.icon}
          <span>{item.label}</span>
          {item.badge && (
            <span className="ml-1 text-[color:var(--accent)]">{item.badge}</span>
          )}
        </Link>
      ))}
    </nav>
  );
}
