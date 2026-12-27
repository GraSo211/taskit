import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireCurrentUser } from "@/lib/dal";
import { getNotes } from "@/lib/personal-data";
import { NotesClient } from "./NotesClient";

export const metadata: Metadata = { title: "Notas" };

export default async function NotesPage() {
  let user: Awaited<ReturnType<typeof requireCurrentUser>>;
  let notes: Awaited<ReturnType<typeof getNotes>>;
  try { [user, notes] = await Promise.all([requireCurrentUser(), getNotes()]); }
  catch (error) { if (error instanceof Error && error.message === "Unauthorized") redirect("/sign-in"); throw error; }
  return <NotesClient userName={user.name} notes={notes} />;
}
