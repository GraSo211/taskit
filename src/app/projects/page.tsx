import { redirect } from "next/navigation";
import { getProjectsData } from "@/lib/dal";
import ProjectsClient from "./ProjectsClient";

export default async function ProjectsPage() {
  let data: Awaited<ReturnType<typeof getProjectsData>>;
  try {
    data = await getProjectsData();
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") redirect("/sign-in");
    throw error;
  }
  return <ProjectsClient data={data} />;
}
