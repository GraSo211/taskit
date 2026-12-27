import type { ComponentType, SVGProps } from "react";
import {
  IconBook, IconCalendar, IconFlag, IconGrid, IconHistory, IconHome, IconNote, IconRepeat, IconSettings, IconTarget, IconTimer, IconWallet,
} from "./icons";

export type Place = { label: string; href: string; icon: ComponentType<SVGProps<SVGSVGElement>> };

const today: Place = { label: "Hoy", href: "/", icon: IconHome };
const calendar: Place = { label: "Calendario", href: "/calendar", icon: IconCalendar };
const notes: Place = { label: "Notas", href: "/notas", icon: IconNote };
const focus: Place = { label: "Enfoque", href: "/enfoque", icon: IconTimer };

export const PLACE_GROUPS: Array<{ label: string; places: Place[] }> = [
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

export const SETTINGS_PLACE: Place = { label: "Avisos", href: "/settings/notifications", icon: IconSettings };

/** The places used every day; the rest stays one tap further, under "Más". */
export const TAB_PLACES = [today, calendar, notes, focus];

export const ALL_PLACES = [...PLACE_GROUPS.flatMap((group) => group.places), SETTINGS_PLACE];
