import { redirect } from "next/navigation";
import { getDashboardData } from "@/lib/dal";
import { getTodayExtras } from "@/lib/personal-data";
import DashboardClient from "./dashboard/DashboardClient";

type HomePageProps = {
  searchParams: Promise<{ vista?: string | string[] | undefined }>;
};

export default async function HomePage({ searchParams }: HomePageProps) {
  const { vista } = await searchParams;
  let data: Awaited<ReturnType<typeof getDashboardData>>;
  let extras: Awaited<ReturnType<typeof getTodayExtras>>;
  try {
    [data, extras] = await Promise.all([getDashboardData(), getTodayExtras()]);
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") redirect("/sign-in");
    throw error;
  }
  return <DashboardClient data={data} extras={extras} view={vista === "tablero" ? "overview" : "today"} />;
}
