import { notFound, redirect } from "next/navigation";
import { getProjectDetailData } from "@/lib/dal";
import ProjectDetailClient from "./ProjectDetailClient";

export default async function ProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ edit?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  let data: Awaited<ReturnType<typeof getProjectDetailData>>;
  try {
    data = await getProjectDetailData(id);
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") redirect("/sign-in");
    throw error;
  }
  if (!data) notFound();
  return <ProjectDetailClient data={data} initialEdit={query.edit === "true"} />;
}
