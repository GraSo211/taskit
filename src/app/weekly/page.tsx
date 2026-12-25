import { redirect } from "next/navigation";
import { getDashboardData, getWeekData } from "@/lib/dal";
import { isValidDateKey } from "@/lib/task-time";
import DashboardClient from "../dashboard/DashboardClient";

type WeeklyPageProps = {
  searchParams: Promise<{ date?: string | string[] | undefined }>;
};

export default async function WeeklyPage({ searchParams }: WeeklyPageProps) {
  const { date } = await searchParams;
  const selectedDateKey = typeof date === "string" && isValidDateKey(date) ? date : undefined;
  const now = new Date();
  let data: Awaited<ReturnType<typeof getDashboardData>>;
  let week: Awaited<ReturnType<typeof getWeekData>>;
  try { [data, week] = await Promise.all([getDashboardData(now, selectedDateKey), getWeekData(now, selectedDateKey)]); }
  catch (error) { if (error instanceof Error && error.message === "Unauthorized") redirect("/sign-in"); throw error; }
  return <DashboardClient data={data} view="weekly" week={week} />;
}
