import { redirect } from "next/navigation";
import { getPaymentAdminData } from "@/lib/dal";
import PaymentAdmin from "./PaymentAdmin";

export default async function PaymentAdminPage() {
  let data: Awaited<ReturnType<typeof getPaymentAdminData>>;
  try {
    data = await getPaymentAdminData();
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") redirect("/sign-in");
    throw error;
  }
  return <PaymentAdmin data={data} />;
}
