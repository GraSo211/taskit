import { redirect } from "next/navigation";
import { getDashboardData, getHistoryData } from "@/lib/dal";
import EventsClient from "./EventsClient";

export default async function EventsPage() {
  let data: Awaited<ReturnType<typeof getDashboardData>>;
  let history: Awaited<ReturnType<typeof getHistoryData>>["history"];
  try {
    [data, { history }] = await Promise.all([getDashboardData(), getHistoryData()]);
  } catch (error) { if (error instanceof Error && error.message === "Unauthorized") redirect("/sign-in"); throw error; }
  return <EventsClient data={data} archived={history.filter((item) => item.kind === "EVENT")} />;
}
