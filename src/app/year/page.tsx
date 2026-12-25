import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getYearData } from "@/lib/dal";
import YearClient from "./YearClient";

export const metadata: Metadata = { title: "Tu año" };

export default async function YearPage({ searchParams }: { searchParams: Promise<{ year?: string | string[] | undefined }> }) {
  const { year } = await searchParams;
  const requested = typeof year === "string" && /^\d{4}$/.test(year) ? Number(year) : undefined;
  let data: Awaited<ReturnType<typeof getYearData>>;
  try { data = await getYearData(new Date(), requested); }
  catch (error) { if (error instanceof Error && error.message === "Unauthorized") redirect("/sign-in"); throw error; }
  return <YearClient key={data.summary.year} data={data} />;
}
