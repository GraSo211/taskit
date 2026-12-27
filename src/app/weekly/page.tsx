import { redirect } from "next/navigation";
import { getDashboardData, getWeekData } from "@/lib/dal";
import { getCheckins, getFocusSessions } from "@/lib/personal-data";
import { addDays, isValidDateKey } from "@/lib/task-time";
import type { WeekExtras } from "@/components/week/WeekBoard";
import DashboardClient from "../dashboard/DashboardClient";

type WeeklyPageProps = {
  searchParams: Promise<{ date?: string | string[] | undefined }>;
};

export default async function WeeklyPage({ searchParams }: WeeklyPageProps) {
  const { date } = await searchParams;
  const selectedDateKey = typeof date === "string" && isValidDateKey(date) ? date : undefined;
  const now = new Date();
  // Wide enough to hold the whole week whichever day it was asked by.
  const near = selectedDateKey ?? now.toISOString().slice(0, 10);
  const span = [addDays(near, -7), addDays(near, 7)] as const;
  let data: Awaited<ReturnType<typeof getDashboardData>>;
  let week: WeekExtras;
  try {
    const [dashboard, planned, checkins, focusSessions] = await Promise.all([
      getDashboardData(now, selectedDateKey), getWeekData(now, selectedDateKey), getCheckins(...span), getFocusSessions(...span),
    ]);
    data = dashboard;
    week = { ...planned, checkins, focusSessions };
  }
  catch (error) { if (error instanceof Error && error.message === "Unauthorized") redirect("/sign-in"); throw error; }
  return <DashboardClient data={data} view="weekly" week={week} />;
}
