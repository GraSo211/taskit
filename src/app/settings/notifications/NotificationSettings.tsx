"use client";

import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore, useState, type FormEvent } from "react";
import {
  createTelegramLink,
  linkCalendar,
  linkTroko,
  removePushSubscription,
  saveNotificationPreferences,
  savePushSubscription,
  unlinkCalendar,
  unlinkTelegram,
  unlinkTroko,
} from "@/app/actions/notifications";
import { DashboardShell } from "@/components/DashboardShell";
import {  } from "@/components/icons";
import { signOut } from "@/lib/auth-client";
import {
  getDevicePushEndpoint,
  isPushSupported,
  needsInstallForPush,
  subscribeToPush,
  unsubscribeFromPush,
} from "@/lib/push-client";
import type { NotificationSettingsView } from "@/lib/notification-preferences";

const emptySubscribe = () => () => {};

type Preferences = Omit<
  NotificationSettingsView,
  "telegramLinked" | "troko" | "calendarLinked" | "pushSubscriptions" | "vapidPublicKey" | "history"
>;

const notificationTypes = [
  {
    key: "dailyDue",
    label: "Tarea diaria a su hora",
    description: "Recibe un aviso cuando llegue la hora que has fijado.",
  },
  {
    key: "upcoming",
    label: "Aviso previo a tareas con hora",
    description: "Te avisamos con antelación de las tareas que tienen hora.",
  },
  {
    key: "overdue",
    label: "Tareas vencidas y resumen",
    description: "Recibe avisos al vencer y un resumen de las tareas que siguen vencidas.",
  },
  {
    key: "weekly",
    label: "Tarea semanal pendiente",
    description: "Te recordamos las tareas semanales que aún tienes por hacer.",
  },
  {
    key: "inactivity",
    label: "Tarea diaria abandonada",
    description: "Te avisamos si pasan varios días sin completar una tarea diaria.",
  },
  {
    key: "payments",
    label: "Pagos por vencer",
    description: "El día antes, el mismo día y si se pasa la fecha. Solo para pagos con día de vencimiento.",
  },
  {
    key: "weeklySummary",
    label: "Resumen de la semana",
    description: "Los domingos por la tarde: lo cumplido, lo que se atascó y los pagos que vienen.",
  },
] as const;

export default function NotificationSettings({
  userName,
  initialSettings,
}: {
  userName: string;
  initialSettings: NotificationSettingsView;
}) {
  const router = useRouter();
  const [settings, setSettings] = useState(initialSettings);
  const [saving, setSaving] = useState(false);
  const [channelBusy, setChannelBusy] = useState<"push" | "telegram" | "troko" | "calendar" | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [telegramUrl, setTelegramUrl] = useState("");
  const [waitingForTelegram, setWaitingForTelegram] = useState(false);
  const [trokoCode, setTrokoCode] = useState("");
  const [calendarUrl, setCalendarUrl] = useState("");
  const [syncedSettings, setSyncedSettings] = useState(initialSettings);

  // Adopt the fresh server snapshot after router.refresh(), keeping local edits
  // otherwise (React's documented "adjust state when props change" pattern).
  if (syncedSettings !== initialSettings) {
    setSyncedSettings(initialSettings);
    setSettings(initialSettings);
  }

  const pushSupported = useSyncExternalStore(
    emptySubscribe,
    () => isPushSupported(),
    () => false,
  );
  const installFirst = useSyncExternalStore(
    emptySubscribe,
    () => needsInstallForPush(),
    () => false,
  );
  // The saved count covers every device; the button is only about this one.
  const [deviceEndpoint, setDeviceEndpoint] = useState<string | null>(null);
  useEffect(() => {
    getDevicePushEndpoint().then(setDeviceEndpoint, () => undefined);
  }, []);
  // The server may have dropped it since (expired, or removed from Claude).
  const subscribedHere = deviceEndpoint !== null && settings.pushSubscriptions > 0;
  const browserTimezone = useSyncExternalStore(
    emptySubscribe,
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || "",
    () => "",
  );

  function updateSettings(patch: Partial<NotificationSettingsView>) {
    setSettings((current) => ({ ...current, ...patch }));
    setMessage("");
    setError("");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    setError("");
    const preferences: Preferences = {
      timezone: settings.timezone,
      pushEnabled: settings.pushEnabled,
      telegramEnabled: settings.telegramEnabled,
      types: settings.types,
      leadMinutes: settings.leadMinutes,
      quietStart: settings.quietStart,
      quietEnd: settings.quietEnd,
      maxPerDay: settings.maxPerDay,
      inactivityDays: settings.inactivityDays,
    };
    try {
      await saveNotificationPreferences(preferences);
      setMessage("Tus cambios se han guardado.");
    } catch {
      setError("No se pudieron guardar los cambios. Inténtalo de nuevo.");
    } finally {
      setSaving(false);
    }
  }

  async function togglePushSubscription() {
    setChannelBusy("push");
    setMessage("");
    setError("");
    try {
      if (deviceEndpoint && subscribedHere) {
        await unsubscribeFromPush();
        await removePushSubscription({ endpoint: deviceEndpoint });
        setDeviceEndpoint(null);
        updateSettings({ pushSubscriptions: Math.max(0, settings.pushSubscriptions - 1) });
        setMessage("Este dispositivo ya no recibirá avisos.");
      } else {
        const subscription = await subscribeToPush();
        await savePushSubscription(subscription);
        setDeviceEndpoint(subscription.endpoint);
        updateSettings({
          pushSubscriptions: settings.pushSubscriptions + 1,
          pushEnabled: true,
        });
        setMessage("Notificaciones push activadas. Guarda los cambios para aplicar tus preferencias.");
      }
    } catch {
      setError("No se pudo actualizar el permiso de notificaciones. Comprueba los ajustes del navegador e inténtalo de nuevo.");
    } finally {
      setChannelBusy(null);
    }
  }

  async function connectTelegram() {
    setChannelBusy("telegram");
    setMessage("");
    setError("");
    setWaitingForTelegram(false);
    setTelegramUrl("");
    const telegramWindow = window.open("about:blank", "_blank");
    if (telegramWindow) telegramWindow.opener = null;
    try {
      const link = await createTelegramLink();
      if (telegramWindow) telegramWindow.location.href = link.url;
      else setTelegramUrl(link.url);
      setWaitingForTelegram(true);
    } catch {
      telegramWindow?.close();
      setError("No se pudo iniciar la conexión con Telegram. Inténtalo de nuevo.");
    } finally {
      setChannelBusy(null);
    }
  }

  async function disconnectTelegram() {
    setChannelBusy("telegram");
    setMessage("");
    setError("");
    try {
      await unlinkTelegram();
      updateSettings({ telegramLinked: false, telegramEnabled: false });
      setWaitingForTelegram(false);
      setMessage("Telegram se ha desconectado.");
    } catch {
      setError("No se pudo desconectar Telegram. Inténtalo de nuevo.");
    } finally {
      setChannelBusy(null);
    }
  }

  async function connectTroko() {
    setChannelBusy("troko");
    setMessage("");
    setError("");
    try {
      const { ok } = await linkTroko({ code: trokoCode });
      if (ok) {
        updateSettings({ troko: "waiting" });
        setTrokoCode("");
      } else {
        setError("Ese código no es válido. Son los 8 caracteres que muestra la pantalla de Troko.");
      }
    } catch {
      setError("No se pudo conectar Troko. Inténtalo de nuevo.");
    } finally {
      setChannelBusy(null);
    }
  }

  async function disconnectTroko() {
    setChannelBusy("troko");
    setMessage("");
    setError("");
    try {
      await unlinkTroko();
      updateSettings({ troko: "none", calendarLinked: false });
      setMessage("Troko se ha desconectado.");
    } catch {
      setError("No se pudo desconectar Troko. Inténtalo de nuevo.");
    } finally {
      setChannelBusy(null);
    }
  }

  async function connectCalendar() {
    setChannelBusy("calendar");
    setMessage("");
    setError("");
    try {
      const result = await linkCalendar({ url: calendarUrl });
      if (result.ok) {
        updateSettings({ calendarLinked: true });
        setCalendarUrl("");
        setMessage("Google Calendar se ha conectado.");
      } else {
        setError({
          address: "Esa no es la dirección secreta en formato iCal. Empieza por https://calendar.google.com/calendar/ical/ y termina en .ics.",
          unreadable: "Google no dejó leer ese calendario. Copia la dirección otra vez e inténtalo de nuevo.",
          unlinked: "Primero conecta Troko.",
        }[result.problem]);
      }
    } catch {
      setError("No se pudo conectar Google Calendar. Inténtalo de nuevo.");
    } finally {
      setChannelBusy(null);
    }
  }

  async function disconnectCalendar() {
    setChannelBusy("calendar");
    setMessage("");
    setError("");
    try {
      await unlinkCalendar();
      updateSettings({ calendarLinked: false });
      setMessage("Google Calendar se ha desconectado.");
    } catch {
      setError("No se pudo desconectar Google Calendar. Inténtalo de nuevo.");
    } finally {
      setChannelBusy(null);
    }
  }

  async function signOutAndReturn() {
    await signOut();
    router.push("/inicio");
    router.refresh();
  }

  return (
    <DashboardShell
      greeting="Hola"
      userName={userName}
      onSignOut={signOutAndReturn}
      heading="Avisos"
      description="Elige qué avisos quieres recibir y cuándo te viene mejor."
    >
      <form onSubmit={(event) => void save(event)} className="ui-enter space-y-5">
        <section className="ui-card-flat p-5 sm:p-6" aria-labelledby="channels-heading">
          <div className="mb-5">
            <h2 id="channels-heading" className="display-type text-xl text-[color:var(--text-primary)]">Canales</h2>
          </div>
          <div className="divide-y divide-[color:var(--line)]">
            <div className="flex flex-col gap-4 py-4 first:pt-0 sm:flex-row sm:items-center sm:justify-between">
              <SwitchRow
                id="push-enabled"
                label="Push"
                description="Avisos directos en este navegador o dispositivo."
                checked={settings.pushEnabled}
                onChange={(checked) => updateSettings({ pushEnabled: checked })}
              />
              <div className="flex flex-col items-start gap-2 sm:items-end">
                <span className="ui-chip">
                  {settings.pushSubscriptions} {settings.pushSubscriptions === 1 ? "suscripción activa" : "suscripciones activas"}
                </span>
                <button
                  type="button"
                  disabled={!pushSupported || channelBusy !== null}
                  onClick={() => void togglePushSubscription()}
                  className="ui-button-ghost disabled:cursor-not-allowed disabled:opacity-50"
                  aria-describedby="push-support-note"
                >
                  {channelBusy === "push"
                    ? "Actualizando…"
                    : subscribedHere
                      ? "Desactivar avisos en este dispositivo"
                      : "Activar notificaciones"}
                </button>
                <p id="push-support-note" className="max-w-md text-xs leading-5 text-[color:var(--text-muted)] sm:text-right">
                  {installFirst
                    ? "En iPhone y iPad primero hay que instalar Taskit: en Safari toca Compartir, «Añadir a pantalla de inicio», y activa los avisos desde ahí."
                    : !pushSupported
                    ? "Este navegador no admite notificaciones push. Prueba con otro navegador o dispositivo."
                    : subscribedHere
                      ? "Solo afecta a este dispositivo; no cambia el permiso del navegador."
                      : "El navegador te pedirá permiso para mostrar avisos."}
                </p>
              </div>
            </div>
            <div className="flex flex-col gap-4 py-4 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
              <SwitchRow
                id="telegram-enabled"
                label="Telegram"
                description="Recibe tus avisos en una conversación privada con Taskit."
                checked={settings.telegramEnabled}
                onChange={(checked) => updateSettings({ telegramEnabled: checked })}
              />
              <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                <span className={`ui-chip ${settings.telegramLinked ? "ui-chip-success" : ""}`}>
                  {settings.telegramLinked ? "Conectado" : "No conectado"}
                </span>
                {settings.telegramLinked ? (
                  <button
                    type="button"
                    disabled={channelBusy !== null}
                    onClick={() => void disconnectTelegram()}
                    className="ui-button-ghost disabled:opacity-50"
                  >
                    {channelBusy === "telegram" ? "Desconectando…" : "Desconectar"}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={channelBusy !== null}
                    onClick={() => void connectTelegram()}
                    className="ui-button-ghost disabled:opacity-50"
                  >
                    {channelBusy === "telegram" ? "Preparando…" : "Conectar Telegram"}
                  </button>
                )}
              </div>
            </div>
            <div className="flex flex-col gap-4 py-4 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-sm font-medium text-[color:var(--text-primary)]">Troko</p>
                <p id="troko-description" className="mt-1 text-xs leading-5 text-[color:var(--text-muted)]">
                  {settings.troko === "waiting"
                    ? "Código guardado. Troko confirmará la conexión en unos segundos."
                    : "Tus tareas por voz y tus avisos en Troko, salvo los de pagos. Dile «conectá Taskit» y escribe aquí el código que muestre."}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:justify-end">
                <span className={`ui-chip ${settings.troko === "linked" ? "ui-chip-success" : ""}`}>
                  {settings.troko === "linked" ? "Conectado" : settings.troko === "waiting" ? "Esperando" : "No conectado"}
                </span>
                {settings.troko === "none" ? (
                  <>
                    <input
                      type="text"
                      className="ui-field w-36 uppercase"
                      value={trokoCode}
                      onChange={(event) => setTrokoCode(event.target.value)}
                      // Enter would submit the whole preferences form.
                      onKeyDown={(event) => {
                        if (event.key !== "Enter") return;
                        event.preventDefault();
                        if (trokoCode.trim() && channelBusy === null) void connectTroko();
                      }}
                      placeholder="XXXX-XXXX"
                      maxLength={12}
                      autoComplete="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      aria-label="Código de Troko"
                      aria-describedby="troko-description"
                    />
                    <button
                      type="button"
                      disabled={channelBusy !== null || !trokoCode.trim()}
                      onClick={() => void connectTroko()}
                      className="ui-button-ghost disabled:opacity-50"
                    >
                      {channelBusy === "troko" ? "Conectando…" : "Conectar Troko"}
                    </button>
                  </>
                ) : (
                  <>
                    {settings.troko === "waiting" && (
                      <button type="button" onClick={() => router.refresh()} className="ui-button-ghost">Actualizar estado</button>
                    )}
                    <button
                      type="button"
                      disabled={channelBusy !== null}
                      onClick={() => void disconnectTroko()}
                      className="ui-button-ghost disabled:opacity-50"
                    >
                      {channelBusy === "troko" ? "Desconectando…" : settings.troko === "waiting" ? "Cancelar" : "Desconectar"}
                    </button>
                  </>
                )}
              </div>
            </div>
            {settings.troko !== "none" && (
              <div className="flex flex-col gap-4 py-4 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[color:var(--text-primary)]">Google Calendar en Troko</p>
                  <p id="calendar-description" className="mt-1 text-xs leading-5 text-[color:var(--text-muted)]">
                    Troko cuenta tus eventos y avisa antes de cada uno. En Google Calendar, abre la configuración de tu calendario, «Integrar el calendario», y copia la «Dirección secreta en formato iCal». Solo permite leer.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:justify-end">
                  <span className={`ui-chip ${settings.calendarLinked ? "ui-chip-success" : ""}`}>
                    {settings.calendarLinked ? "Conectado" : "No conectado"}
                  </span>
                  {settings.calendarLinked ? (
                    <button type="button" disabled={channelBusy !== null} onClick={() => void disconnectCalendar()} className="ui-button-ghost disabled:opacity-50">
                      {channelBusy === "calendar" ? "Desconectando…" : "Desconectar"}
                    </button>
                  ) : (
                    <>
                      <input
                        // Hidden like a password, since whoever has it can read the calendar.
                        type="password"
                        className="ui-field w-36"
                        value={calendarUrl}
                        onChange={(event) => setCalendarUrl(event.target.value)}
                        // Enter would submit the whole preferences form.
                        onKeyDown={(event) => {
                          if (event.key !== "Enter") return;
                          event.preventDefault();
                          if (calendarUrl.trim() && channelBusy === null) void connectCalendar();
                        }}
                        placeholder="https://…"
                        autoComplete="off"
                        aria-label="Dirección secreta en formato iCal"
                        aria-describedby="calendar-description"
                      />
                      <button type="button" disabled={channelBusy !== null || !calendarUrl.trim()} onClick={() => void connectCalendar()} className="ui-button-ghost disabled:opacity-50">
                        {channelBusy === "calendar" ? "Conectando…" : "Conectar"}
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
          {waitingForTelegram && !initialSettings.telegramLinked && (
            <div className="mt-4 rounded-[var(--radius-sm)] border border-[color:var(--line)] bg-[color:var(--canvas-raised)] p-4">
              <p role="status" aria-live="polite" className="text-sm leading-6 text-[color:var(--text-secondary)]">
                Estamos esperando la confirmación de Telegram. Recarga en unos segundos para comprobar la conexión.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <button type="button" onClick={() => router.refresh()} className="ui-button-ghost">Actualizar estado</button>
                {telegramUrl && <a href={telegramUrl} target="_blank" rel="noopener noreferrer" className="text-sm text-[color:var(--accent-soft)] underline underline-offset-4">Abrir Telegram</a>}
              </div>
            </div>
          )}
        </section>

        <section className="ui-card-flat p-5 sm:p-6" aria-labelledby="types-heading">
          <div className="mb-5">
            <h2 id="types-heading" className="display-type text-xl text-[color:var(--text-primary)]">Tipos de aviso</h2>
          </div>
          <div className="divide-y divide-[color:var(--line)]">
            {notificationTypes.map(({ key, label, description }) => (
              <SwitchRow
                key={key}
                id={`type-${key}`}
                label={label}
                description={description}
                checked={settings.types[key]}
                onChange={(checked) =>
                  updateSettings({ types: { ...settings.types, [key]: checked } })
                }
                className="py-4 first:pt-0 last:pb-0"
              />
            ))}
          </div>
        </section>

        <section className="ui-card-flat p-5 sm:p-6" aria-labelledby="schedule-heading">
          <div className="mb-5">
            <h2 id="schedule-heading" className="display-type text-xl text-[color:var(--text-primary)]">Horarios y límites</h2>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <label htmlFor="lead-minutes" className="ui-label">
              Antelación previa
              <select
                id="lead-minutes"
                className="ui-field mt-2"
                value={settings.leadMinutes}
                onChange={(event) => updateSettings({ leadMinutes: Number(event.target.value) as Preferences["leadMinutes"] })}
              >
                <option value={60}>1 hora</option>
                <option value={120}>2 horas</option>
                <option value={240}>4 horas</option>
                <option value={1440}>24 horas</option>
              </select>
            </label>
            <div>
              <p className="ui-label">Horas de silencio</p>
              <div className="mt-2 grid grid-cols-2 gap-3">
                <label htmlFor="quiet-start" className="sr-only">Desde</label>
                <input id="quiet-start" type="time" className="ui-field" value={settings.quietStart} onChange={(event) => updateSettings({ quietStart: event.target.value })} aria-label="Inicio de las horas de silencio" />
                <label htmlFor="quiet-end" className="sr-only">Hasta</label>
                <input id="quiet-end" type="time" className="ui-field" value={settings.quietEnd} onChange={(event) => updateSettings({ quietEnd: event.target.value })} aria-label="Fin de las horas de silencio" />
              </div>
            </div>
            <label htmlFor="max-per-day" className="ui-label">
              Máximo de avisos al día
              <input id="max-per-day" type="number" min={1} max={20} step={1} required className="ui-field mt-2" value={settings.maxPerDay} onChange={(event) => updateSettings({ maxPerDay: Number(event.target.value) })} />
              <span className="mt-2 block text-xs font-normal normal-case tracking-normal text-[color:var(--text-muted)]">Los pagos, el resumen de las 20:00 y el semanal no cuentan.</span>
            </label>
            <label htmlFor="inactivity-days" className="ui-label">
              Días de inactividad
              <input id="inactivity-days" type="number" min={2} max={14} step={1} required className="ui-field mt-2" value={settings.inactivityDays} onChange={(event) => updateSettings({ inactivityDays: Number(event.target.value) })} />
            </label>
            <label htmlFor="timezone" className="ui-label sm:col-span-2">
              Zona horaria
              <input id="timezone" type="text" required className="ui-field mt-2" value={settings.timezone} onChange={(event) => updateSettings({ timezone: event.target.value })} />
              <span className="mt-2 block text-xs font-normal normal-case tracking-normal text-[color:var(--text-muted)]">
                {browserTimezone ? `Zona del navegador: ${browserTimezone}.` : "Indica la zona horaria en la que quieres recibir los avisos."}
                {browserTimezone && browserTimezone !== settings.timezone && (
                  <button type="button" onClick={() => updateSettings({ timezone: browserTimezone })} className="ml-2 min-h-8 text-[color:var(--accent-soft)] underline underline-offset-4">
                    Usar esta zona
                  </button>
                )}
              </span>
            </label>
          </div>
        </section>

        <div className="flex flex-col gap-3 border-t border-[color:var(--line)] pt-5 sm:flex-row sm:items-center sm:justify-between">
          <div aria-live="polite" className="min-h-6 text-sm">
            {saving ? <p role="status" className="text-[color:var(--text-secondary)]">Guardando tus cambios…</p> : message && <p role="status" className="text-[color:var(--success)]">{message}</p>}
            {error && <p role="alert" className="text-[color:var(--danger)]">{error}</p>}
          </div>
          <button type="submit" disabled={saving || channelBusy !== null} className="ui-button disabled:cursor-wait disabled:opacity-50">
            {saving ? "Guardando…" : "Guardar cambios"}
          </button>
        </div>
      </form>

      {initialSettings.history.length > 0 && (
        <section className="ui-card-flat mt-5 p-5 sm:p-6" aria-labelledby="history-heading">
          <div className="mb-5">
            <h2 id="history-heading" className="display-type text-xl text-[color:var(--text-primary)]">
              Últimos avisos
            </h2>
          </div>
          <ul className="divide-y divide-[color:var(--line)]">
            {initialSettings.history.map((entry) => (
              <li key={entry.id} className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-[color:var(--text-primary)]">{entry.title}</span>
                  <span className="mt-1 block whitespace-pre-line text-xs leading-5 text-[color:var(--text-muted)]">{entry.body}</span>
                </span>
                <time
                  dateTime={entry.sentAt}
                  className="ui-chip shrink-0 tabular-nums whitespace-nowrap"
                >
                  {new Intl.DateTimeFormat("es-ES", {
                    dateStyle: "short",
                    timeStyle: "short",
                    timeZone: initialSettings.timezone,
                  }).format(new Date(entry.sentAt))}
                </time>
              </li>
            ))}
          </ul>
        </section>
      )}
    </DashboardShell>
  );
}

function SwitchRow({
  id,
  label,
  description,
  checked,
  onChange,
  className = "py-4",
}: {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  className?: string;
}) {
  const descriptionId = `${id}-description`;
  return (
    <label htmlFor={id} className={`flex min-w-0 items-center justify-between gap-5 ${className}`}>
      <span className="min-w-0">
        <span className="block text-sm font-medium text-[color:var(--text-primary)]">{label}</span>
        <span id={descriptionId} className="mt-1 block text-xs leading-5 text-[color:var(--text-muted)]">{description}</span>
      </span>
      <span className="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full">
        <input
          id={id}
          type="checkbox"
          role="switch"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          aria-describedby={descriptionId}
          className="peer absolute inset-0 z-10 m-0 h-full w-full cursor-pointer opacity-0"
        />
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-full bg-[color:var(--surface-raised)] transition-colors peer-checked:bg-[color:var(--accent)]" />
        <span aria-hidden="true" className="pointer-events-none z-0 ml-1 size-5 rounded-full bg-[color:var(--text-muted)] transition-transform peer-checked:translate-x-5 peer-checked:bg-white peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-[color:var(--accent-soft)]" />
      </span>
    </label>
  );
}
