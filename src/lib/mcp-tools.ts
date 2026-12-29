import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { saveCheckin, saveFocusSession } from "@/app/actions/day";
import { createEvent, deleteEvent, setEventDayOutcome, updateEvent } from "@/app/actions/events";
import { createNote, deleteNote, noteToTask, updateNote } from "@/app/actions/notes";
import {
  createTelegramLink,
  linkTroko,
  removePushSubscriptions,
  saveNotificationPreferences,
  unlinkTelegram,
  unlinkTroko,
} from "@/app/actions/notifications";
import {
  createPayment,
  createPaymentCategory,
  importOdsPayments,
  setPaymentActive,
  setPaymentMonth,
  updatePayment,
} from "@/app/actions/payments";
import { setTaskFocus } from "@/app/actions/focus";
import {
  deleteQuickTask,
  setQuickTaskCarryOver,
  setQuickTaskCompletion,
  updateQuickTask,
} from "@/app/actions/quick-tasks";
import {
  addSubtask,
  createTask,
  deleteProject,
  deleteSubtaskBranch,
  moveSubtask,
  renameSubtask,
  restoreTask,
  setDailyCompletionCount,
  setSubtaskCompletion,
  setTaskCompletion,
  setWeeklyCompletionCount,
  updateTask,
} from "@/app/actions/tasks";
import {
  getDashboardData,
  getHistoryData,
  getMonthData,
  getOwnedTask,
  getPaymentAdminData,
  getPaymentsPageData,
  getProjectDetailData,
  getProjectsData,
  getWeekData,
  getYearData,
  requireCurrentUser,
} from "@/lib/dal";
import { defineTool, type McpTool } from "@/lib/mcp-server";
import { completeAllToday, createQuickTaskFor, getUserTimezone, listTodayTasks, setTodayTaskDone } from "@/lib/mcp-tasks";
import { getNotificationSettings } from "@/lib/notification-preferences";
import { currentMonthKey, isValidMonthKey } from "@/lib/payment-logic";
import { getSearchIndex } from "@/lib/search-index";
import { searchItems } from "@/lib/search-logic";
import { reviewWeek } from "@/lib/week-review";
import { getCheckins, getFocusSessions, getNotes } from "@/lib/personal-data";
import { DAY_LINE_MAX_LENGTH, ENERGY_LABELS, FOCUS_MAX_MINUTES, MOOD_LABELS, NOTE_COLORS, NOTE_MAX_LENGTH } from "@/lib/personal-types";
import { prisma } from "@/lib/prisma";
import { addDays, dbDateToDateKey, getMondayWeekWindow, isValidDateKey, localDateKey, normalizeTimezone } from "@/lib/task-time";
import type { WeekDay } from "@/lib/week-logic";

// Every tool runs as the user set by runAsUser() and goes through the same
// server actions as the web app, so validation and ownership rules are shared.
//
// The update actions replace the whole record and fill omitted fields with
// defaults, so the editar_* tools first merge the changes into the stored one.

const READ = { readOnlyHint: true };
const CREATE = { destructiveHint: false, idempotentHint: false };
const UPDATE = { destructiveHint: false, idempotentHint: true };
const DELETE = { destructiveHint: true, idempotentHint: true };

const id = (what: string) => z.string().trim().min(1).describe(`id ${what}`);
const title = z.string().trim().min(1).max(120);
const description = z.string().trim().max(1000).nullable();
const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, "Usá HH:MM");
const reminderTime = time.nullable().describe("Hora de aviso HH:MM; null para no tener");
const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isValidDateKey, "Fecha inválida").describe("YYYY-MM-DD");
const monthKey = z.string().regex(/^\d{4}-\d{2}$/).refine(isValidMonthKey, "Mes inválido").describe("YYYY-MM");
const timezone = z.string().trim().min(1).max(100).describe("Zona horaria IANA; por defecto, la del usuario");
const amount = z.number().int().min(0).max(1_000_000_000).describe("Monto en pesos argentinos, sin decimales");
const none = z.strictObject({});

const routineFields = {
  title,
  description: description.optional(),
  frequency: z.enum(["DAILY", "WEEKLY"]).describe("DAILY: se cumple por día. WEEKLY: se cumple targetCount veces por semana"),
  targetCount: z.number().int().min(1).max(100).describe("Repeticiones por día (DAILY) o por semana (WEEKLY)"),
  scheduledWeekdays: z.array(z.number().int().min(0).max(6)).max(7)
    .describe("Solo DAILY: días en que toca, 0=domingo a 6=sábado. Vacío: todos los días"),
  reminderTime: reminderTime.optional(),
  timezone: timezone.optional(),
  startDate: dateKey.optional(),
};

const projectFields = {
  title,
  description: description.optional(),
  reminderTime: reminderTime.optional(),
  timezone: timezone.optional(),
  startDate: dateKey.optional(),
};

const eventFields = {
  title,
  description: description.optional(),
  duration: z.number().int().min(1).max(366).describe("Duración en días"),
  mode: z.enum(["MANUAL", "AUTOMATIC"])
    .describe("MANUAL: cada día se marca a mano. AUTOMATIC: los días se cumplen solos salvo que se marquen como fallados"),
  failurePolicy: z.enum(["STOP", "CONTINUE"]).describe("STOP: un día fallado bloquea los siguientes. CONTINUE: el evento sigue"),
  reminderTime: reminderTime.optional(),
  timezone: timezone.optional(),
  startDate: dateKey.optional(),
};

const paymentFields = {
  title,
  categoryId: id("de la categoría (ver listar_pagos)"),
  kind: z.enum(["MONTHLY", "INSTALLMENTS", "ONE_TIME"]).describe("Mensual, en cuotas o por única vez"),
  amount,
  note: z.string().trim().max(500).nullable().optional(),
  dueDay: z.number().int().min(1).max(31).nullable().optional().describe("Día de vencimiento"),
  installmentsTotal: z.number().int().min(1).max(600).nullable().optional().describe("Cantidad de cuotas; solo y obligatorio con INSTALLMENTS"),
};

/** Drops omitted fields so they cannot overwrite stored values in a merge. */
function given<T extends Record<string, unknown>>(changes: T): Partial<T> {
  return Object.fromEntries(Object.entries(changes).filter(([, value]) => value !== undefined)) as Partial<T>;
}

async function ownedTask(taskId: string, type: "ROUTINE" | "PROJECT" | "EVENT" | "ONE_OFF", notFound: string) {
  const user = await requireCurrentUser();
  const task = await getOwnedTask(taskId, user.id);
  if (task?.type !== type) throw new Error(notFound);
  return task;
}

const ownedRoutine = (taskId: string) => ownedTask(taskId, "ROUTINE", "Rutina no encontrada");

const todayFor = (task: { timezone: string }) => localDateKey(new Date(), normalizeTimezone(task.timezone));

/**
 * A quick task only shows on its own day, or today when carried over. A
 * completion on any other day would be stored but never seen.
 */
async function assertQuickTaskDay(userId: string, task: { id: string; timezone: string; startDate: Date; undated?: boolean }, date: string) {
  if (task.undated) {
    if (date === todayFor(task)) return;
    throw new Error("Esta tarea no tiene fecha: marcala sin indicar dateKey");
  }
  const ownDay = dbDateToDateKey(task.startDate);
  if (date === ownDay) return;
  if (date === todayFor(task) && (await listTodayTasks(userId)).some((item) => item.id === task.id)) return;
  throw new Error(`Esta tarea rápida es del ${ownDay}: indicá dateKey ${ownDay} para marcarla`);
}

/** Time zone and start date for a new task, from the user's own clock. */
async function scheduleDefaults(input: { timezone?: string; startDate?: string }) {
  const user = await requireCurrentUser();
  const zone = normalizeTimezone(input.timezone ?? await getUserTimezone(user.id));
  return { timezone: zone, startDate: input.startDate ?? localDateKey(new Date(), zone) };
}

function storedFields(task: NonNullable<Awaited<ReturnType<typeof getOwnedTask>>>) {
  return {
    title: task.title,
    description: task.description,
    reminderTime: task.reminderTime,
    timezone: task.timezone,
    startDate: dbDateToDateKey(task.startDate),
  };
}

function refreshDailyViews() {
  revalidatePath("/daily");
  revalidatePath("/dashboard");
}

const todayTools = [
  defineTool({
    name: "listar_tareas_hoy",
    title: "Listar las tareas de hoy",
    description:
      "Devuelve las rutinas diarias programadas para hoy y las tareas rápidas del día en Taskit, con su estado (done), repeticiones (count/target) y hora de aviso.",
    annotations: READ,
    input: none,
    run: async () => listTodayTasks((await requireCurrentUser()).id),
  }),
  defineTool({
    name: "ver_dia",
    title: "Ver el tablero de un día",
    description:
      "Devuelve el tablero de cualquier día (hoy por defecto): rutinas diarias y semanales con su progreso, tareas rápidas, tareas sin fecha (undatedTasks), lo que quedó sin hacer de ayer si no se arrastra solo (leftovers) y resumen de pagos pendientes del mes actual.",
    annotations: READ,
    input: z.strictObject({ dateKey: dateKey.optional() }),
    run: async (args) => {
      const data = await getDashboardData(new Date(), args.dateKey);
      return {
        progress: data.progress,
        routines: data.tasks.map((task) => ({ ...task, history: undefined })),
        quickTasks: data.quickTasks,
        undatedTasks: data.undatedTasks,
        leftovers: data.leftovers,
        quickTaskCarryOver: data.quickTaskCarryOver,
        payments: data.payments,
      };
    },
  }),
  defineTool({
    name: "marcar_tarea",
    title: "Marcar o desmarcar una tarea",
    description:
      "Marca como hecha (done: true) o pendiente (done: false) una rutina diaria o tarea rápida, hoy o en una fecha pasada. Para rutinas semanales usá registrar_progreso_semanal.",
    annotations: UPDATE,
    input: z.strictObject({
      taskId: id("de la tarea"),
      done: z.boolean().default(true).describe("true para hecha, false para pendiente"),
      dateKey: dateKey.optional(),
    }),
    run: async ({ taskId, done, dateKey: date }) => {
      const user = await requireCurrentUser();
      const task = await getOwnedTask(taskId, user.id);
      if (!task) throw new Error("Tarea no encontrada");
      if (done && task.type === "ONE_OFF") await assertQuickTaskDay(user.id, task, date ?? todayFor(task));
      if (date === undefined) {
        const result = await setTodayTaskDone(user.id, taskId, done);
        refreshDailyViews();
        return result;
      }
      const setCompletion = task.type === "ONE_OFF" ? setQuickTaskCompletion : setTaskCompletion;
      await setCompletion({ taskId, dateKey: date, completed: done });
      return { id: task.id, title: task.title, done, dateKey: date };
    },
  }),
  defineTool({
    name: "completar_todas_hoy",
    title: "Completar todas las tareas de hoy",
    description: "Marca como hechas todas las rutinas diarias y tareas rápidas de hoy que siguen pendientes.",
    annotations: UPDATE,
    input: none,
    run: async () => {
      const result = await completeAllToday((await requireCurrentUser()).id);
      refreshDailyViews();
      return result;
    },
  }),
];

const plannedDay = (day: WeekDay) => ({
  dateKey: day.dateKey,
  items: day.items.map(({ id: taskId, kind, title: name, time: hour, done, count, target }) => ({ id: taskId, kind, title: name, time: hour, done, count, target })),
});

const planningTools = [
  defineTool({
    name: "listar_tareas_sin_fecha",
    title: "Listar las tareas sin fecha",
    description: "Devuelve las tareas rápidas que esperan sin un día asignado. Para planificar una, usá editar_tarea_rapida con dateKey.",
    annotations: READ,
    input: none,
    run: async () => (await getDashboardData()).undatedTasks.map(({ id: taskId, title: name, completed }) => ({ id: taskId, title: name, done: completed })),
  }),
  defineTool({
    name: "elegir_foco_hoy",
    title: "Elegir las 3 de hoy",
    description:
      "Destaca (focused: true) o deja de destacar una tarea entre las tres más importantes de hoy. Admite rutinas diarias, tareas rápidas y eventos; una tarea sin fecha pasa a ser de hoy.",
    annotations: UPDATE,
    input: z.strictObject({ taskId: id("de la tarea"), focused: z.boolean().default(true) }),
    run: setTaskFocus,
  }),
  defineTool({
    name: "ver_semana",
    title: "Ver la semana",
    description: "Devuelve de lunes a domingo las rutinas diarias, tareas rápidas y eventos de cada día. Sin dateKey, la semana actual.",
    annotations: READ,
    input: z.strictObject({ dateKey: dateKey.optional().describe("Cualquier día de la semana buscada, YYYY-MM-DD") }),
    run: async (args) => (await getWeekData(new Date(), args.dateKey)).days.map(plannedDay),
  }),
  defineTool({
    name: "ver_mes",
    title: "Ver el mes",
    description: "Devuelve cada día del mes con sus rutinas diarias, tareas rápidas y eventos, y los pagos con día de vencimiento. Sin monthKey, el mes actual.",
    annotations: READ,
    input: z.strictObject({ monthKey: monthKey.optional() }),
    run: async (args) => {
      const month = await getMonthData(new Date(), args.monthKey);
      return { monthKey: month.monthKey, days: month.days.filter((day) => day.dateKey.startsWith(month.monthKey)).map(plannedDay), payments: month.payments };
    },
  }),
  defineTool({
    name: "ver_anio",
    title: "Ver el año en días",
    description: "Devuelve cuántas rutinas, tareas y días de eventos se completaron en el año, por mes y por día. Los días sin nada completado se omiten.",
    annotations: READ,
    input: z.strictObject({ year: z.number().int().min(2000).max(9999).optional().describe("Por defecto, el año actual") }),
    run: async (args) => {
      const { summary } = await getYearData(new Date(), args.year);
      return { ...summary, days: summary.days.filter((day) => day.count > 0).map(({ dateKey: day, count }) => ({ dateKey: day, count })) };
    },
  }),
];

const quickTaskTools = [
  defineTool({
    name: "crear_tarea_rapida",
    title: "Crear una tarea rápida",
    description: "Crea una tarea rápida (de un solo día) en Taskit, para hoy, para otra fecha o sin fecha (dateKey: null).",
    annotations: CREATE,
    input: z.strictObject({ title, reminderTime: reminderTime.optional(), dateKey: dateKey.nullable().optional().describe("YYYY-MM-DD; null para dejarla sin fecha y sin hora") }),
    run: async (args) => {
      const result = await createQuickTaskFor((await requireCurrentUser()).id, args);
      refreshDailyViews();
      return result;
    },
  }),
  defineTool({
    name: "editar_tarea_rapida",
    title: "Editar una tarea rápida",
    description: "Cambia el título, la hora de aviso o el día de una tarea rápida. Al cambiarla de día vuelve a quedar pendiente.",
    annotations: UPDATE,
    input: z.strictObject({ taskId: id("de la tarea rápida"), title: title.optional(), reminderTime: reminderTime.optional(), dateKey: dateKey.nullable().optional().describe("Nuevo día, YYYY-MM-DD; hoy o posterior. null la deja sin fecha y sin hora") }),
    run: async ({ taskId, ...changes }) => {
      const task = await ownedTask(taskId, "ONE_OFF", "Tarea rápida no encontrada");
      return updateQuickTask({ taskId, title: task.title, reminderTime: changes.dateKey === null ? null : task.reminderTime, ...given(changes) });
    },
  }),
  defineTool({
    name: "eliminar_tarea_rapida",
    title: "Eliminar una tarea rápida",
    description: "Elimina una tarea rápida de forma permanente. No se puede restaurar.",
    annotations: DELETE,
    input: z.strictObject({ taskId: id("de la tarea rápida") }),
    run: deleteQuickTask,
  }),
  defineTool({
    name: "configurar_arrastre_tareas_rapidas",
    title: "Configurar el arrastre de tareas rápidas",
    description: "Activa o desactiva que las tareas rápidas sin completar pasen a los días siguientes.",
    annotations: UPDATE,
    input: z.strictObject({ enabled: z.boolean() }),
    run: setQuickTaskCarryOver,
  }),
];

const routineTools = [
  defineTool({
    name: "listar_rutinas",
    title: "Listar las rutinas",
    description: "Devuelve la configuración de todas las rutinas diarias y semanales, incluidas las que no tocan hoy o todavía no empezaron.",
    annotations: READ,
    input: none,
    run: async () => {
      const user = await requireCurrentUser();
      const routines = await prisma.task.findMany({
        where: { userId: user.id, type: "ROUTINE", isActive: true, deletedAt: null },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      });
      return routines.map((task) => ({
        id: task.id,
        ...storedFields(task),
        frequency: task.frequency,
        targetCount: task.targetCount,
        scheduledWeekdays: task.scheduledWeekdays,
      }));
    },
  }),
  defineTool({
    name: "ver_historial_rutina",
    title: "Ver el cumplimiento de una rutina",
    description:
      "Devuelve el progreso de una rutina hasta una fecha (hoy por defecto): los últimos 84 días si es diaria, o esa semana si es semanal.",
    annotations: READ,
    input: z.strictObject({ taskId: id("de la rutina"), dateKey: dateKey.optional() }),
    run: async (args) => {
      await ownedRoutine(args.taskId);
      const data = await getDashboardData(new Date(), args.dateKey);
      const routine = data.tasks.find((task) => task.id === args.taskId);
      if (!routine) throw new Error("La rutina todavía no había empezado en esa fecha");
      return routine;
    },
  }),
  defineTool({
    name: "crear_rutina",
    title: "Crear una rutina",
    description: "Crea una rutina diaria o semanal. Sin startDate empieza hoy.",
    annotations: CREATE,
    input: z.strictObject({
      ...routineFields,
      targetCount: routineFields.targetCount.default(1),
      scheduledWeekdays: routineFields.scheduledWeekdays.default([]),
    }),
    run: async (args) => createTask({ ...args, ...await scheduleDefaults(args), type: "ROUTINE" }),
  }),
  defineTool({
    name: "editar_rutina",
    title: "Editar una rutina",
    description: "Cambia los campos indicados de una rutina; los omitidos quedan igual.",
    annotations: UPDATE,
    input: z.strictObject(routineFields).partial().extend({ taskId: id("de la rutina") }),
    run: async ({ taskId, ...changes }) => {
      const task = await ownedRoutine(taskId);
      return updateTask({
        ...storedFields(task),
        frequency: task.frequency,
        targetCount: task.targetCount,
        scheduledWeekdays: task.scheduledWeekdays,
        ...given(changes),
        taskId,
        type: "ROUTINE",
      });
    },
  }),
  defineTool({
    name: "registrar_repeticiones",
    title: "Registrar repeticiones de una rutina diaria",
    description: "Fija cuántas repeticiones se hicieron de una rutina diaria en un día (hoy por defecto). Reemplaza el valor anterior; 0 lo borra.",
    annotations: UPDATE,
    input: z.strictObject({ taskId: id("de la rutina diaria"), count: z.number().int().min(0).max(1000), dateKey: dateKey.optional() }),
    run: async (args) => {
      const task = await ownedRoutine(args.taskId);
      return setDailyCompletionCount({ ...args, dateKey: args.dateKey ?? todayFor(task) });
    },
  }),
  defineTool({
    name: "registrar_progreso_semanal",
    title: "Registrar el progreso de una rutina semanal",
    description: "Fija cuántas veces se cumplió una rutina semanal en una semana (la actual por defecto). Reemplaza el valor anterior; 0 lo borra.",
    annotations: UPDATE,
    input: z.strictObject({
      taskId: id("de la rutina semanal"),
      count: z.number().int().min(0).max(1000),
      dateKey: dateKey.optional().describe("Cualquier día de la semana a registrar, YYYY-MM-DD"),
    }),
    run: async ({ taskId, count, dateKey: date }) => {
      const task = await ownedRoutine(taskId);
      return setWeeklyCompletionCount({ taskId, count, weekStart: getMondayWeekWindow(date ?? todayFor(task)).start });
    },
  }),
];

const subtaskIds = { taskId: id("del proyecto"), subtaskId: id("de la subtarea") };

const projectTools = [
  defineTool({
    name: "listar_proyectos",
    title: "Listar los proyectos",
    description: "Devuelve los proyectos con su progreso y su árbol de subtareas.",
    annotations: READ,
    input: none,
    run: async () => (await getProjectsData()).projects,
  }),
  defineTool({
    name: "ver_proyecto",
    title: "Ver un proyecto",
    description: "Devuelve un proyecto con su árbol de subtareas, zona horaria y hora de aviso.",
    annotations: READ,
    input: z.strictObject({ taskId: id("del proyecto") }),
    run: async ({ taskId }) => {
      const data = await getProjectDetailData(taskId);
      if (!data) throw new Error("Proyecto no encontrado");
      return data.project;
    },
  }),
  defineTool({
    name: "crear_proyecto",
    title: "Crear un proyecto",
    description: "Crea un proyecto, opcionalmente con subtareas de primer nivel. Para anidar más, usá agregar_subtarea.",
    annotations: CREATE,
    input: z.strictObject({ ...projectFields, subtasks: z.array(title).default([]).describe("Títulos de las subtareas, en orden") }),
    run: async ({ subtasks, ...args }) => createTask({
      ...args,
      ...await scheduleDefaults(args),
      type: "PROJECT",
      subtasks: subtasks.map((subtask) => ({ title: subtask })),
    }),
  }),
  defineTool({
    name: "editar_proyecto",
    title: "Editar un proyecto",
    description: "Cambia los campos indicados de un proyecto; los omitidos y las subtareas quedan igual.",
    annotations: UPDATE,
    input: z.strictObject(projectFields).partial().extend({ taskId: id("del proyecto") }),
    run: async ({ taskId, ...changes }) => {
      const task = await ownedTask(taskId, "PROJECT", "Proyecto no encontrado");
      return updateTask({ ...storedFields(task), ...given(changes), taskId, type: "PROJECT" });
    },
  }),
  defineTool({
    name: "eliminar_proyecto",
    title: "Eliminar un proyecto",
    description: "Envía un proyecto al historial. Se puede recuperar con restaurar_del_historial.",
    annotations: DELETE,
    input: z.strictObject({ taskId: id("del proyecto") }),
    run: deleteProject,
  }),
  defineTool({
    name: "agregar_subtarea",
    title: "Agregar una subtarea",
    description: "Agrega una subtarea a un proyecto, en el primer nivel o dentro de otra subtarea.",
    annotations: CREATE,
    input: z.strictObject({
      taskId: subtaskIds.taskId,
      title,
      parentId: id("de la subtarea madre; null u omitido para el primer nivel").nullable().optional(),
      position: z.number().int().min(0).optional().describe("Posición entre sus hermanas desde 0; por defecto, al final"),
    }),
    run: addSubtask,
  }),
  defineTool({
    name: "renombrar_subtarea",
    title: "Renombrar una subtarea",
    description: "Cambia el título de una subtarea.",
    annotations: UPDATE,
    input: z.strictObject({ ...subtaskIds, title }),
    run: renameSubtask,
  }),
  defineTool({
    name: "marcar_subtarea",
    title: "Marcar o desmarcar una subtarea",
    description: "Marca una subtarea, y todas las que contiene, como hecha o pendiente. El proyecto se completa solo cuando están todas hechas.",
    annotations: UPDATE,
    input: z.strictObject({ ...subtaskIds, done: z.boolean().default(true) }),
    run: ({ done, ...ids }) => setSubtaskCompletion({ ...ids, completed: done }),
  }),
  defineTool({
    name: "mover_subtarea",
    title: "Mover una subtarea",
    description: "Reordena una subtarea o la pasa, con su contenido, a otra subtarea madre.",
    annotations: UPDATE,
    input: z.strictObject({
      ...subtaskIds,
      parentId: id("de la subtarea madre de destino; null para el primer nivel").nullable(),
      position: z.number().int().min(0).describe("Posición final entre sus hermanas, desde 0"),
    }),
    run: moveSubtask,
  }),
  defineTool({
    name: "eliminar_subtarea",
    title: "Eliminar una subtarea",
    description: "Elimina de forma permanente una subtarea y todas las que contiene. No se puede restaurar.",
    annotations: DELETE,
    input: z.strictObject(subtaskIds),
    run: deleteSubtaskBranch,
  }),
];

const eventTools = [
  defineTool({
    name: "listar_eventos",
    title: "Listar los eventos",
    description: "Devuelve los eventos con su configuración y el estado de cada uno de sus días.",
    annotations: READ,
    input: none,
    run: async () => (await getDashboardData()).events,
  }),
  defineTool({
    name: "crear_evento",
    title: "Crear un evento",
    description: "Crea un evento o desafío de varios días seguidos. Sin startDate empieza hoy.",
    annotations: CREATE,
    input: z.strictObject({
      ...eventFields,
      mode: eventFields.mode.default("MANUAL"),
      failurePolicy: eventFields.failurePolicy.default("STOP"),
    }),
    run: async (args) => createEvent({ ...args, ...await scheduleDefaults(args) }),
  }),
  defineTool({
    name: "editar_evento",
    title: "Editar un evento",
    description:
      "Cambia los campos indicados de un evento; los omitidos quedan igual. Si ya empezó o tiene días marcados, solo se pueden cambiar title, description y reminderTime.",
    annotations: UPDATE,
    input: z.strictObject(eventFields).partial().extend({ taskId: id("del evento") }),
    run: async ({ taskId, ...changes }) => {
      const task = await ownedTask(taskId, "EVENT", "Evento no encontrado");
      return updateEvent({
        ...storedFields(task),
        duration: task.eventDuration,
        mode: task.eventMode,
        failurePolicy: task.eventFailurePolicy,
        ...given(changes),
        taskId,
      });
    },
  }),
  defineTool({
    name: "marcar_dia_evento",
    title: "Marcar un día de un evento",
    description:
      "Marca un día de un evento (hoy por defecto) como cumplido o fallado, o quita la marca con PENDING. Los eventos automáticos solo aceptan FAILED y PENDING.",
    annotations: UPDATE,
    input: z.strictObject({
      taskId: id("del evento"),
      outcome: z.enum(["COMPLETED", "FAILED", "PENDING"]),
      dateKey: dateKey.optional(),
    }),
    run: async ({ taskId, outcome, dateKey: date }) => {
      const task = await ownedTask(taskId, "EVENT", "Evento no encontrado");
      return setEventDayOutcome({ taskId, dateKey: date ?? todayFor(task), outcome: outcome === "PENDING" ? null : outcome });
    },
  }),
  defineTool({
    name: "eliminar_evento",
    title: "Eliminar un evento",
    description: "Envía un evento al historial. Se puede recuperar con restaurar_del_historial.",
    annotations: DELETE,
    input: z.strictObject({ taskId: id("del evento") }),
    run: deleteEvent,
  }),
];

const historyTools = [
  defineTool({
    name: "ver_historial",
    title: "Ver el historial",
    description: "Devuelve los proyectos y eventos eliminados, que se pueden restaurar.",
    annotations: READ,
    input: none,
    run: async () => (await getHistoryData()).history,
  }),
  defineTool({
    name: "restaurar_del_historial",
    title: "Restaurar un proyecto o evento",
    description: "Recupera un proyecto o evento eliminado. Usa el id que da ver_historial.",
    annotations: UPDATE,
    input: z.strictObject({ taskId: id("del proyecto o evento") }),
    run: restoreTask,
  }),
];

const paymentTools = [
  defineTool({
    name: "ver_pagos_mes",
    title: "Ver los pagos de un mes",
    description: "Devuelve los pagos de un mes (el actual por defecto) con su monto, vencimiento, estado y totales.",
    annotations: READ,
    input: z.strictObject({ monthKey: monthKey.optional() }),
    run: async (args) => (await getPaymentsPageData(args.monthKey)).month,
  }),
  defineTool({
    name: "listar_pagos",
    title: "Listar los pagos y categorías",
    description: "Devuelve la configuración de todos los pagos, activos e inactivos, y las categorías con sus ids.",
    annotations: READ,
    input: none,
    run: async () => {
      const { categories, payments } = await getPaymentAdminData();
      return { categories, payments };
    },
  }),
  defineTool({
    name: "crear_pago",
    title: "Crear un pago",
    description: "Crea un pago mensual, en cuotas o por única vez. Sin startMonth empieza en el mes actual.",
    annotations: CREATE,
    input: z.strictObject({ ...paymentFields, startMonth: monthKey.optional() }),
    run: (args) => createPayment({ ...args, startMonth: args.startMonth ?? currentMonthKey() }),
  }),
  defineTool({
    name: "editar_pago",
    title: "Editar un pago",
    description: "Cambia los campos indicados de un pago; los omitidos quedan igual. Para el monto o la nota de un solo mes usá registrar_pago_mes.",
    annotations: UPDATE,
    input: z.strictObject({ ...paymentFields, startMonth: monthKey }).partial().extend({ paymentId: id("del pago") }),
    run: async ({ paymentId, ...changes }) => {
      const user = await requireCurrentUser();
      const payment = await prisma.payment.findFirst({ where: { id: paymentId, userId: user.id } });
      if (!payment) throw new Error("Pago no encontrado");
      const kind = changes.kind ?? payment.kind;
      return updatePayment({
        title: payment.title,
        note: payment.note,
        categoryId: payment.categoryId,
        amount: payment.amount,
        dueDay: payment.dueDay,
        startMonth: payment.startMonth,
        // Only installment payments may keep a stored installment count.
        installmentsTotal: kind === "INSTALLMENTS" ? payment.installmentsTotal : null,
        ...given(changes),
        kind,
        paymentId,
      });
    },
  }),
  defineTool({
    name: "activar_pago",
    title: "Activar o desactivar un pago",
    description: "Activa o desactiva un pago. Desactivado deja de aparecer en los meses, pero conserva sus datos.",
    annotations: UPDATE,
    input: z.strictObject({ paymentId: id("del pago"), active: z.boolean() }),
    run: ({ paymentId, active }) => setPaymentActive(paymentId, active),
  }),
  defineTool({
    name: "registrar_pago_mes",
    title: "Registrar un pago en un mes",
    description: "Marca un pago como pagado o pendiente en un mes (el actual por defecto), o cambia su monto o nota solo en ese mes. Indicá al menos uno de paid, amount o note.",
    annotations: UPDATE,
    input: z.strictObject({
      paymentId: id("del pago"),
      monthKey: monthKey.optional(),
      paid: z.boolean().optional(),
      amount: amount.nullable().optional().describe("Monto de ese mes en pesos argentinos; null vuelve al habitual"),
      note: z.string().trim().max(500).nullable().optional(),
    }),
    run: (args) => setPaymentMonth({ ...args, monthKey: args.monthKey ?? currentMonthKey() }),
  }),
  defineTool({
    name: "crear_categoria_pago",
    title: "Crear una categoría de pagos",
    description: "Crea una categoría para agrupar pagos.",
    annotations: CREATE,
    input: z.strictObject({ name: z.string().trim().min(1).max(60) }),
    run: createPaymentCategory,
  }),
  defineTool({
    name: "importar_pagos_ods",
    title: "Importar los pagos de la planilla",
    description: "Importa la lista de pagos predefinida de la planilla ODS, sin repetir los que ya existen por título. Usala solo si el usuario la pide.",
    annotations: { destructiveHint: false, idempotentHint: true },
    input: none,
    run: importOdsPayments,
  }),
];

async function notificationSettings() {
  const { vapidPublicKey, ...settings } = await getNotificationSettings();
  return { ...settings, pushAvailable: vapidPublicKey !== null };
}

const notificationTools = [
  defineTool({
    name: "ver_notificaciones",
    title: "Ver los ajustes de avisos",
    description:
      "Devuelve las preferencias de avisos, los canales vinculados y los últimos avisos enviados. Igual que abrir esa página, la primera vez activa los avisos con los valores por defecto.",
    // Not read-only: the first visit creates the preferences row.
    annotations: UPDATE,
    input: none,
    run: notificationSettings,
  }),
  defineTool({
    name: "configurar_notificaciones",
    title: "Configurar los avisos",
    description: "Cambia las preferencias de avisos indicadas; las omitidas quedan igual.",
    annotations: UPDATE,
    input: z.strictObject({
      timezone: timezone.describe("Zona horaria IANA"),
      pushEnabled: z.boolean(),
      telegramEnabled: z.boolean(),
      types: z.strictObject({
        dailyDue: z.boolean(),
        upcoming: z.boolean(),
        overdue: z.boolean(),
        weekly: z.boolean(),
        inactivity: z.boolean(),
        payments: z.boolean().describe("Pagos por vencer: la víspera, el día y al quedar vencidos"),
        weeklySummary: z.boolean().describe("Resumen de la semana, los domingos"),
      }).partial().describe("Tipos de aviso a activar o desactivar"),
      leadMinutes: z.number().int().min(15).max(10080).describe("Minutos de anticipación"),
      quietStart: time.describe("Inicio del horario silencioso, HH:MM"),
      quietEnd: time.describe("Fin del horario silencioso, HH:MM"),
      maxPerDay: z.number().int().min(1).max(20),
      inactivityDays: z.number().int().min(2).max(14),
    }).partial(),
    run: async ({ types, ...changes }) => {
      const current = await getNotificationSettings();
      await saveNotificationPreferences({
        ...current,
        ...given(changes),
        types: { ...current.types, ...given(types ?? {}) },
      });
      return notificationSettings();
    },
  }),
  defineTool({
    name: "posponer_aviso",
    title: "Posponer un aviso",
    description: "Pospone 1 hora un aviso ya enviado, como el botón de Telegram: se repite si la tarea sigue pendiente. Usa el id de history en ver_notificaciones.",
    annotations: UPDATE,
    input: z.strictObject({ notificationId: id("del aviso") }),
    run: async ({ notificationId }) => {
      const user = await requireCurrentUser();
      const snoozedUntil = new Date(Date.now() + 60 * 60 * 1000);
      const { count } = await prisma.notificationLog.updateMany({
        where: { id: notificationId, userId: user.id },
        data: { snoozedUntil },
      });
      if (count === 0) throw new Error("Aviso no encontrado");
      return { id: notificationId, snoozedUntil: snoozedUntil.toISOString() };
    },
  }),
  defineTool({
    name: "vincular_telegram",
    title: "Vincular Telegram",
    description: "Genera un enlace, válido por 15 minutos, que el usuario tiene que abrir para recibir avisos por Telegram. Anula el enlace anterior.",
    annotations: CREATE,
    input: none,
    run: createTelegramLink,
  }),
  defineTool({
    name: "desvincular_telegram",
    title: "Desvincular Telegram",
    description: "Desvincula el chat de Telegram. Para volver a recibir avisos ahí hay que vincularlo de nuevo.",
    annotations: DELETE,
    input: none,
    run: unlinkTelegram,
  }),
  defineTool({
    name: "vincular_troko",
    title: "Vincular GraCo",
    description: "Vincula la asistente de voz GraCo con el código de 8 caracteres que muestra en su pantalla. GraCo lo confirma en unos segundos y reemplaza a la anterior.",
    annotations: UPDATE,
    input: z.strictObject({ code: z.string().trim().min(8).max(40).describe("Código de la pantalla de GraCo") }),
    run: linkTroko,
  }),
  defineTool({
    name: "desvincular_troko",
    title: "Desvincular GraCo",
    description: "Le quita a GraCo el acceso a la cuenta y los avisos. Para volver a usarla hay que vincularla de nuevo.",
    annotations: DELETE,
    input: none,
    run: unlinkTroko,
  }),
  defineTool({
    name: "eliminar_suscripciones_push",
    title: "Quitar los avisos push",
    description: "Quita los avisos push de todos los dispositivos. Para volver a activarlos hay que hacerlo desde cada navegador.",
    annotations: DELETE,
    input: none,
    run: removePushSubscriptions,
  }),
];

const noteText = z.string().trim().min(1).max(NOTE_MAX_LENGTH).describe("Texto de la nota. Cada línea que empieza con «- » es un ítem de lista, y con «- [x] », uno ya hecho");
const noteColor = z.enum(NOTE_COLORS).describe("Color del papel");
const pinned = z.boolean().describe("true la fija arriba de todo");

const searchTools = [
  defineTool({
    name: "buscar",
    title: "Buscar en todo",
    description: "Busca por palabras en tareas, rutinas, proyectos y sus subtareas, eventos, notas y pagos. Devuelve el id y el tipo de cada resultado, para seguir con la herramienta que corresponda.",
    annotations: READ,
    input: z.strictObject({ text: z.string().trim().min(1).max(200).describe("Palabras que deben aparecer todas, sin importar acentos ni mayúsculas") }),
    run: async ({ text }) => searchItems(await getSearchIndex(), text, 30).map(({ id: itemId, kind, title, detail }) => ({ id: itemId, kind, title, detail })),
  }),
];

const noteTools = [
  defineTool({
    name: "listar_notas",
    title: "Listar las notas",
    description: "Devuelve las notas del corcho, primero las fijadas y después las más nuevas.",
    annotations: READ,
    input: none,
    run: getNotes,
  }),
  defineTool({
    name: "crear_nota",
    title: "Crear una nota",
    description: "Clava una nota en el corcho, para ideas, datos o listas. Lo que haya que hacer va mejor como tarea.",
    annotations: CREATE,
    input: z.strictObject({ text: noteText, color: noteColor.optional(), pinned: pinned.optional() }),
    run: createNote,
  }),
  defineTool({
    name: "editar_nota",
    title: "Editar una nota",
    description: "Cambia el texto, el color o si está fijada. El texto se reemplaza entero.",
    annotations: UPDATE,
    input: z.strictObject({ noteId: id("de la nota"), text: noteText.optional(), color: noteColor.optional(), pinned: pinned.optional() }),
    run: updateNote,
  }),
  defineTool({
    name: "convertir_nota_en_tarea",
    title: "Convertir una nota en tarea",
    description: "Pasa una nota de hasta 120 caracteres a tarea sin fecha y la quita del corcho.",
    annotations: { destructiveHint: false, idempotentHint: false },
    input: z.strictObject({ noteId: id("de la nota") }),
    run: async ({ noteId }) => noteToTask({ noteId, timezone: await getUserTimezone((await requireCurrentUser()).id) }),
  }),
  defineTool({
    name: "eliminar_nota",
    title: "Eliminar una nota",
    description: "Elimina una nota de forma permanente. No se puede restaurar.",
    annotations: DELETE,
    input: z.strictObject({ noteId: id("de la nota") }),
    run: deleteNote,
  }),
];

const daysBack = z.number().int().min(1).max(366).default(30).describe("Cuántos días hacia atrás, contando hoy");

/** Today for the user, and the first of the days asked for. */
async function recentSpan(days: number) {
  const today = localDateKey(new Date(), await getUserTimezone((await requireCurrentUser()).id));
  return { from: addDays(today, 1 - days), today };
}
const scale = (labels: readonly string[]) => labels.map((label, index) => `${index + 1} ${label.toLowerCase()}`).join(", ");

const wellbeingTools = [
  defineTool({
    name: "ver_enfoque",
    title: "Ver el tiempo de enfoque",
    description: "Devuelve las sesiones del temporizador de enfoque, de la más nueva a la más vieja, y el total de minutos.",
    annotations: READ,
    input: z.strictObject({ days: daysBack }),
    run: async ({ days }) => {
      const { from, today } = await recentSpan(days);
      const sessions = await getFocusSessions(from, today);
      return { totalMinutes: sessions.reduce((sum, session) => sum + session.minutes, 0), sessions };
    },
  }),
  defineTool({
    name: "registrar_enfoque",
    title: "Registrar una sesión de enfoque",
    description: "Anota un rato de enfoque que terminó recién, hecho sin el temporizador de la web.",
    annotations: CREATE,
    input: z.strictObject({
      minutes: z.number().int().min(1).max(FOCUS_MAX_MINUTES),
      title: z.string().trim().max(120).optional().describe("En qué trabajó"),
      taskId: id("de la tarea, si fue en una").optional(),
    }),
    run: async (args) => {
      const timezone = await getUserTimezone((await requireCurrentUser()).id);
      return saveFocusSession({ ...args, id: randomUUID(), timezone, startedAt: new Date(Date.now() - args.minutes * 60_000).toISOString() });
    },
  }),
  defineTool({
    name: "ver_animo",
    title: "Ver el ánimo y el diario",
    description: `Devuelve el ánimo (${scale(MOOD_LABELS)}), la energía (${scale(ENERGY_LABELS)}) y la línea de diario de los días anotados.`,
    annotations: READ,
    input: z.strictObject({ days: daysBack }),
    run: async ({ days }) => {
      const { from, today } = await recentSpan(days);
      return getCheckins(from, today);
    },
  }),
  defineTool({
    name: "ver_balance_semana",
    title: "Ver el balance de la semana",
    description: "Devuelve lo hecho, el ánimo y los minutos de enfoque de cada día de la semana, el mejor día, las rutinas sin fallar, la que más costó y la diferencia en puntos con la semana anterior. Compara solo los días que ya terminaron. Sin dateKey, la semana actual.",
    annotations: READ,
    input: z.strictObject({ dateKey: dateKey.optional().describe("Cualquier día de la semana buscada, YYYY-MM-DD") }),
    run: async (args) => {
      const week = await getWeekData(new Date(), args.dateKey);
      const span = [week.days[0].dateKey, week.days[6].dateKey] as const;
      const [checkins, focusSessions] = await Promise.all([getCheckins(...span), getFocusSessions(...span)]);
      return reviewWeek({ ...week, checkins, focusSessions });
    },
  }),
  defineTool({
    name: "registrar_animo",
    title: "Registrar el ánimo y el diario del día",
    description: `Anota cómo va un día: ánimo (${scale(MOOD_LABELS)}), energía (${scale(ENERGY_LABELS)}) y una línea de diario. Sin dateKey, hoy. Lo que se omite no cambia.`,
    annotations: UPDATE,
    input: z.strictObject({
      dateKey: dateKey.optional(),
      mood: z.number().int().min(1).max(5).nullable().optional(),
      energy: z.number().int().min(1).max(5).nullable().optional(),
      line: z.string().trim().max(DAY_LINE_MAX_LENGTH).nullable().optional().describe("Una línea de diario sobre ese día"),
    }),
    run: async (args) => saveCheckin({ ...args, dateKey: args.dateKey ?? (await recentSpan(1)).today }),
  }),
];

export const MCP_TOOLS: readonly McpTool[] = [
  ...searchTools,
  ...todayTools,
  ...planningTools,
  ...quickTaskTools,
  ...routineTools,
  ...projectTools,
  ...eventTools,
  ...historyTools,
  ...paymentTools,
  ...noteTools,
  ...wellbeingTools,
  ...notificationTools,
];
