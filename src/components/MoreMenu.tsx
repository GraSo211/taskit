"use client";

import type { FocusEvent, KeyboardEvent, MouseEvent, ReactNode } from "react";

/** The "···" of a row. It closes on Escape, on leaving it and after choosing. */
export function MoreMenu({ label, children }: { label: string; children: ReactNode }) {
  function onKeyDown(event: KeyboardEvent<HTMLDetailsElement>) {
    if (event.key !== "Escape" || !event.currentTarget.open) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.open = false;
    event.currentTarget.querySelector<HTMLElement>("summary")?.focus();
  }
  function onBlur(event: FocusEvent<HTMLDetailsElement>) {
    // Without a new target the focus went to nothing that can hold it, as when a click lands inside.
    if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
  }
  function onClick(event: MouseEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest("button, a")) event.currentTarget.closest("details")?.removeAttribute("open");
  }
  return <details className="ui-menu" onKeyDown={onKeyDown} onBlur={onBlur}>
    <summary aria-label={label}><span aria-hidden="true">···</span></summary>
    <div className="ui-menu-popover" onClick={onClick}>{children}</div>
  </details>;
}
