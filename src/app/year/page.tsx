import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getYearData } from "@/lib/dal";
import { getCheckins } from "@/lib/personal-data";
import YearClient from "./YearClient";

export const metadata: Metadata = { title: "Tu año" };

export default async function YearPage({ searchParams }: { searchParams: Promise<{ year?: string | string[] | undefined }> }) {
  const { year } = await searchParams;
  const requested = typeof year === "string" && /^\d{4}$/.test(year) ? Number(year) : undefined;
  let data: Awaited<ReturnType<typeof getYearData>>;
  try { data = await getYearData(new Date(), requested); }
  catch (error) { if (error instanceof Error && error.message === "Unauthorized") redirect("/sign-in"); throw error; }
  const shown = data.summary.year;
  const checkins = await getCheckins(`${shown}-01-01`, `${shown}-12-31`);
  return <YearClient key={shown} data={data} checkins={checkins} />;
}
