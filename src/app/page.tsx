import { redirect } from "next/navigation";
import { getDashboardData } from "@/lib/dal";
import DashboardClient from "./dashboard/DashboardClient";

type HomePageProps = {
  searchParams: Promise<{ vista?: string | string[] | undefined }>;
};

export default async function HomePage({ searchParams }: HomePageProps) {
  const { vista } = await searchParams;
  let data: Awaited<ReturnType<typeof getDashboardData>>;
  try {
    data = await getDashboardData();
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") redirect("/sign-in");
    throw error;
  }
  return <DashboardClient data={data} view={vista === "tablero" ? "overview" : "today"} />;
}
