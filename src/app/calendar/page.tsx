import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getMonthData } from "@/lib/dal";
import { CalendarClient } from "./CalendarClient";

export const metadata: Metadata = { title: "Calendario" };

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ month?: string | string[] | undefined }> }) {
  const { month } = await searchParams;
  let data: Awaited<ReturnType<typeof getMonthData>>;
  try { data = await getMonthData(new Date(), typeof month === "string" ? month : undefined); }
  catch (error) { if (error instanceof Error && error.message === "Unauthorized") redirect("/sign-in"); throw error; }
  return <CalendarClient data={data} />;
}
