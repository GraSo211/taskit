import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getDashboardData } from "@/lib/dal";
import { getFocusSessions } from "@/lib/personal-data";
import { addDays } from "@/lib/task-time";
import { buildToday } from "@/lib/today-logic";
import { FocusClient, type FocusOption } from "./FocusClient";

export const metadata: Metadata = { title: "Enfoque" };

export default async function FocusPage() {
  const utcToday = new Date().toISOString().slice(0, 10);
  let data: Awaited<ReturnType<typeof getDashboardData>>;
  let sessions: Awaited<ReturnType<typeof getFocusSessions>>;
  try { [data, sessions] = await Promise.all([getDashboardData(), getFocusSessions(addDays(utcToday, -7), addDays(utcToday, 1))]); }
  catch (error) { if (error instanceof Error && error.message === "Unauthorized") redirect("/sign-in"); throw error; }
  const { day, week, undated } = buildToday(data);
  const options: FocusOption[] = [
    { label: "Hoy", items: day }, { label: "Metas de la semana", items: week }, { label: "Sin fecha", items: undated },
  ].map(({ label, items }) => ({ label, items: items.filter((item) => !item.done).map(({ id, title }) => ({ id, title })) }))
    .concat({ label: "Proyectos", items: data.projects.filter((project) => !project.completed).map(({ id, title }) => ({ id, title })) })
    .filter(({ items }) => items.length > 0);
  return <FocusClient userName={data.user.name} options={options} sessions={sessions} />;
}
