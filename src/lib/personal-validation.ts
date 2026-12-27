import { z } from "zod";

import { DAY_LINE_MAX_LENGTH, FOCUS_MAX_MINUTES, NOTE_COLORS, NOTE_MAX_LENGTH } from "./personal-types";
import { quickTaskDateKeySchema, taskIdSchema } from "./task-validation";
import { normalizeTimezone } from "./task-time";

const noteText = z.string().trim().min(1).max(NOTE_MAX_LENGTH);

export const createNoteSchema = z.object({
  text: noteText,
  color: z.enum(NOTE_COLORS).default("yellow"),
  pinned: z.boolean().default(false),
});
export const updateNoteSchema = z.object({
  noteId: taskIdSchema,
  text: noteText.optional(),
  color: z.enum(NOTE_COLORS).optional(),
  pinned: z.boolean().optional(),
});
export const noteIdSchema = z.object({ noteId: taskIdSchema });
export const noteToTaskSchema = noteIdSchema.extend({
  timezone: z.string().trim().min(1).max(100).transform(normalizeTimezone),
});

export const focusSessionSchema = z.object({
  id: z.uuid(),
  taskId: taskIdSchema.nullable().default(null),
  title: z.string().trim().max(120).default(""),
  minutes: z.number().int().min(1).max(FOCUS_MAX_MINUTES),
  startedAt: z.iso.datetime(),
  timezone: z.string().trim().min(1).max(100).transform(normalizeTimezone),
});

const level = z.number().int().min(1).max(5).nullable().optional();
export const checkinSchema = z.object({
  dateKey: quickTaskDateKeySchema, mood: level, energy: level,
  // An emptied line is a deleted one.
  line: z.string().trim().max(DAY_LINE_MAX_LENGTH).nullable().optional().transform((line) => line === "" ? null : line),
}).refine((day) => day.mood !== undefined || day.energy !== undefined || day.line !== undefined, "Nothing to save");
