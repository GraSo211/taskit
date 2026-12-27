import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

export function IconCheck({ className, ...props }: IconProps) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className} aria-hidden="true" {...props}><path d="m5 12 4 4L19 6" /></svg>;
}
export function IconHome({ className, ...props }: IconProps) { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true" {...props}><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z"/><path d="M9 21v-7h6v7"/></svg>; }
export function IconCalendar({ className, ...props }: IconProps) { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true" {...props}><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>; }
export function IconTarget({ className, ...props }: IconProps) { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true" {...props}><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><path d="m16 8 4-4M17 4h3v3"/></svg>; }
export function IconPlus({ className, ...props }: IconProps) { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className} aria-hidden="true" {...props}><path d="M12 5v14M5 12h14"/></svg>; }
export function IconArrow({ className, ...props }: IconProps) { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true" {...props}><path d="M5 12h13M13 6l6 6-6 6"/></svg>; }
export function IconMenu({ className, ...props }: IconProps) { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true" {...props}><path d="M4 7h16M4 12h16M4 17h16"/></svg>; }
export function IconHistory({ className, ...props }: IconProps) { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true" {...props}><path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1"/><path d="M3 4v4h4"/><path d="M12 8v4.5l3 1.8"/></svg>; }
export function IconWallet({ className, ...props }: IconProps) { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true" {...props}><rect x="3" y="5" width="18" height="15" rx="2.5"/><path d="M3 9h18M16 14h.01M6 5V3.5h12"/></svg>; }
export function IconStar({ className, ...props }: IconProps) { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" className={className} aria-hidden="true" {...props}><path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8Z"/></svg>; }
export function IconGrid({ className, ...props }: IconProps) { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true" {...props}><path d="M4 4h4v4H4ZM10 4h4v4h-4ZM16 4h4v4h-4ZM4 10h4v4H4ZM10 10h4v4h-4ZM16 10h4v4h-4ZM4 16h4v4H4ZM10 16h4v4h-4ZM16 16h4v4h-4Z"/></svg>; }

/** Line icons that share one stroke, so the navigation reads as a set. */
function line(paths: string) {
  return function LineIcon({ className, ...props }: IconProps) {
    return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true" {...props}><path d={paths} /></svg>;
  };
}
export const IconSun = line("M12 7.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9ZM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4");
export const IconMoon = line("M20 14.2A8 8 0 1 1 9.8 4a6.5 6.5 0 0 0 10.2 10.2Z");
export const IconClock = line("M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17ZM12 7.5V12l3 2");
export const IconPalette = line("M12 3a9 9 0 1 0 0 18c1.4 0 2-1 2-1.9 0-1.5-1.3-1.7-1.3-2.9 0-.9.7-1.5 1.7-1.5H17a4 4 0 0 0 4-4C21 6.3 17 3 12 3ZM7.5 11.5h.01M10 7.5h.01M15 7.5h.01");
export const IconBook = line("M5 4h14v16H5ZM12 4v16M8 8h1.5M8 12h1.5M15 8h1.5M15 12h1.5");
export const IconRepeat = line("M4 11V9a3 3 0 0 1 3-3h12l-3-3M20 13v2a3 3 0 0 1-3 3H5l3 3");
export const IconNote = line("M5 4h14v10l-6 6H5ZM19 14h-6v6M8.5 8.5h7M8.5 12h3");
export const IconTimer = line("M12 6a7.5 7.5 0 1 1 0 15 7.5 7.5 0 0 1 0-15ZM12 13.5 15 10M9.5 2.5h5M12 2.5V6");
export const IconFlag = line("M5 21V4M5 4.5c5-2.5 8 2.5 14 0V14c-6 2.5-9-2.5-14 0");
export const IconFlame = line("M12 21a6.5 6.5 0 0 0 6.5-6.5c0-4.5-4-6-4-11-3 1.5-5 4.5-5 7.5-1-.5-1.5-1.5-1.5-2.5-1.5 1.5-2.5 3.7-2.5 6A6.5 6.5 0 0 0 12 21Z");
export const IconSettings = line("M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5");
export const IconPlay = line("M7 4.5v15l12-7.5Z");
export const IconPause = line("M8 5v14M16 5v14");
export const IconReset = line("M4 5v5h5M4.5 10a8 8 0 1 1-.4 4");
export const IconPin = line("M9 3h6l-1 6 3.5 3.5h-11L10 9ZM12 12.5V21");
export const IconTrash = line("M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5");
export const IconClose = line("M6 6l12 12M18 6 6 18");
export const IconSearch = line("M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13ZM15.5 15.5 20 20");
