import { redirect } from "next/navigation";
import { getPaymentsPageData } from "@/lib/dal";
import PaymentsChecklist from "./PaymentsChecklist";

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ month?: string | string[] | undefined }> }) {
  const { month } = await searchParams;
  let data: Awaited<ReturnType<typeof getPaymentsPageData>>;
  try {
    data = await getPaymentsPageData(month);
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") redirect("/sign-in");
    throw error;
  }
  return <PaymentsChecklist data={data} />;
}
