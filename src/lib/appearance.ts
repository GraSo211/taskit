export const MODES = ["auto", "light", "dark"] as const;
export const PALETTES = ["carmesi", "brasa", "sakura", "real", "oceano", "neon", "mono"] as const;
export const SCENES = ["pradera", "estanque", "arrecife", "cielo", "pueblo"] as const;

export type Mode = (typeof MODES)[number];
export type Palette = (typeof PALETTES)[number];
export type SceneName = (typeof SCENES)[number];
export type Look = { mode: Mode; palette: Palette; scene: SceneName };
export type Phase = "manana" | "mediodia" | "tarde" | "noche";

export const DEFAULT_LOOK: Look = { mode: "auto", palette: "carmesi", scene: "pradera" };
export const LOOK_STORAGE_KEY = "taskit-look";

export const MODE_LABELS: Record<Mode, string> = { auto: "Según la hora", light: "Claro", dark: "Oscuro" };
export const PALETTE_LABELS: Record<Palette, string> = {
  carmesi: "Carmesí", brasa: "Brasa", sakura: "Sakura", real: "Real", oceano: "Océano", neon: "Neón", mono: "Mono",
};
export const SCENE_LABELS: Record<SceneName, string> = {
  pradera: "Pradera", estanque: "Estanque", arrecife: "Arrecife", cielo: "Cielo nocturno", pueblo: "Pueblo nevado",
};

/** "According to the hour" is light from 7:00 to 18:59. */
const DAY_STARTS = 7;
const DAY_ENDS = 19;

export function resolveMode(mode: Mode, hour: number): "light" | "dark" {
  if (mode !== "auto") return mode;
  return hour >= DAY_STARTS && hour < DAY_ENDS ? "light" : "dark";
}

export function phaseOfHour(hour: number): Phase {
  if (hour >= 5 && hour < 11) return "manana";
  if (hour >= 11 && hour < 17) return "mediodia";
  if (hour >= 17 && hour < 20) return "tarde";
  return "noche";
}

export function greetingFor(hour: number): string {
  if (hour >= 5 && hour < 12) return "Buen día";
  if (hour >= 12 && hour < 20) return "Buenas tardes";
  return "Buenas noches";
}

/** Whatever is stored may be old or edited by hand, so each field falls back on its own. */
export function parseLook(raw: string | null | undefined): Look {
  let stored: Partial<Record<keyof Look, unknown>> = {};
  try {
    const value: unknown = JSON.parse(raw ?? "");
    if (value && typeof value === "object") stored = value;
  } catch { /* Nothing usable was stored. */ }
  const pick = <T extends string>(options: readonly T[], value: unknown, fallback: T) =>
    options.find((option) => option === value) ?? fallback;
  return {
    mode: pick(MODES, stored.mode, DEFAULT_LOOK.mode),
    palette: pick(PALETTES, stored.palette, DEFAULT_LOOK.palette),
    scene: pick(SCENES, stored.scene, DEFAULT_LOOK.scene),
  };
}

export function nextPalette(palette: Palette): Palette {
  return PALETTES[(PALETTES.indexOf(palette) + 1) % PALETTES.length];
}

/** Runs before the first paint, so it repeats resolveMode in plain JavaScript. */
export const LOOK_SCRIPT = `(function(){var d=document.documentElement,l={};try{l=JSON.parse(localStorage.getItem(${JSON.stringify(LOOK_STORAGE_KEY)}))||{}}catch(e){}`
  + `var h=new Date().getHours(),m=l.mode==="light"||l.mode==="dark"?l.mode:(h>=${DAY_STARTS}&&h<${DAY_ENDS}?"light":"dark");`
  + `d.dataset.mode=m;d.dataset.palette=${JSON.stringify(PALETTES)}.indexOf(l.palette)<0?${JSON.stringify(DEFAULT_LOOK.palette)}:l.palette})()`;
