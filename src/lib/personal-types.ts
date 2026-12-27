export const NOTE_COLORS = ["yellow", "pink", "blue", "green", "orange", "violet"] as const;
export type NoteColor = (typeof NOTE_COLORS)[number];
export const NOTE_COLOR_LABELS: Record<NoteColor, string> = {
  yellow: "Amarillo", pink: "Rosa", blue: "Azul", green: "Verde", orange: "Naranja", violet: "Violeta",
};
export const NOTE_MAX_LENGTH = 1000;
export type BoardNote = { id: string; text: string; color: NoteColor; pinned: boolean; createdAt: string };

export const FOCUS_MAX_MINUTES = 60;
export type FocusSessionItem = { id: string; taskId: string | null; title: string; minutes: number; dateKey: string; startedAt: string };

/** Moods go from 1 (bad) to 5 (great), and energy from 1 (none) to 5 (full). */
export const MOOD_LABELS = ["Mal", "Regular", "Normal", "Bien", "Genial"] as const;
export const ENERGY_LABELS = ["Sin energía", "Poca", "Normal", "Bastante", "A tope"] as const;
export type DayCheckin = { dateKey: string; mood: number | null; energy: number | null; line: string | null };
export const DAY_LINE_MAX_LENGTH = 160;
