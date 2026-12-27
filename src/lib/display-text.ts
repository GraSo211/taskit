/** Any date in Spanish. Noon keeps it on its own day whatever the timezone of the device. */
export const formatDay = (dateKey: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("es", options).format(new Date(`${dateKey}T12:00:00`));

/** "martes, 29 de diciembre" */
export const longDate = (dateKey: string) => formatDay(dateKey, { weekday: "long", day: "numeric", month: "long" });

/** "45 min", "2 h" or "1 h 20 min". */
export function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours > 0 && `${hours} h`, (rest > 0 || hours === 0) && `${rest} min`].filter(Boolean).join(" ");
}

export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
