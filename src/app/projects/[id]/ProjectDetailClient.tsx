"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { addSubtask, deleteProject, deleteSubtaskBranch, moveSubtask, renameSubtask, setSubtaskCompletion, updateTask } from "@/app/actions/tasks";
import { DashboardShell } from "@/components/DashboardShell";
import { MoreMenu } from "@/components/MoreMenu";
import { TaskTree } from "@/components/TaskTree";
import { signOut } from "@/lib/auth-client";
import type { ProjectDetail } from "@/lib/dal";
import { ProjectDeleteDialog } from "../ProjectDeleteDialog";
import { ProjectEditor } from "../ProjectEditor";
import { ProjectTrail } from "../ProjectTrail";
import "@/app/views.css";
import "../projects.css";

type Data = { user: { id: string; name: string; email: string; image: string | null }; project: ProjectDetail };

export default function ProjectDetailClient({ data, initialEdit = false }: { data: Data; initialEdit?: boolean }) {
  const { project } = data;
  const router = useRouter();
  const [editorOpen, setEditorOpen] = useState(initialEdit);
  const [pendingDelete, setPendingDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (initialEdit) router.replace(`/projects/${project.id}`);
  }, [initialEdit, project.id, router]);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await action();
      router.refresh();
    } catch {
      setError("No se pudo guardar el cambio. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  async function save(values: { title: string; description: string; startDate: string; reminderTime: string; timezone: string }) {
    await updateTask({ taskId: project.id, type: "PROJECT", ...values, reminderTime: values.reminderTime || null });
    setEditorOpen(false);
    router.refresh();
  }

  async function remove() {
    setBusy(true);
    setError("");
    try {
      await deleteProject({ taskId: project.id });
      router.push("/projects");
      router.refresh();
    } catch {
      setError("No se pudo eliminar el proyecto. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    await signOut();
    router.push("/inicio");
    router.refresh();
  }

  return (
    <DashboardShell userName={data.user.name} onSignOut={logout} heading={project.title} description={project.description || "Un paso cada vez. Aquí puedes ordenar el camino."}>
      <section className="project-detail-view ui-enter" aria-label={`Proyecto ${project.title}`} aria-busy={busy}>
        <div className="project-detail-topline"><Link href="/projects" className="project-back-link">← Proyectos</Link><span className="project-detail-date">Desde el {new Intl.DateTimeFormat("es-ES", { dateStyle: "long" }).format(new Date(`${project.startDate}T00:00:00`))}</span>
          <MoreMenu label="Acciones del proyecto">
            <button type="button" onClick={() => setEditorOpen(true)}>Editar</button>
            <button type="button" className="is-danger" onClick={() => { setError(""); setPendingDelete(true); }}>Eliminar proyecto</button>
          </MoreMenu>
        </div>
        <ProjectTrail subtasks={project.subtasks} />
        {error && !pendingDelete && <p className="vw-state-message" role="alert">{error}</p>}
        {busy && <p className="project-saving" aria-live="polite">Guardando…</p>}
        <section className="ui-card project-task-panel" aria-labelledby="project-tasks-title">
          <h2 id="project-tasks-title">Tareas del proyecto</h2>
          <TaskTree
            taskId={project.id}
            taskTitle={project.title}
            subtasks={project.subtasks}
            onToggle={(id, completedValue) => run(() => setSubtaskCompletion({ taskId: project.id, subtaskId: id, completed: completedValue }))}
            onAdd={(parentId, title) => run(() => addSubtask({ taskId: project.id, parentId, title }))}
            onRename={(id, title) => run(() => renameSubtask({ taskId: project.id, subtaskId: id, title }))}
            onDelete={(id) => run(() => deleteSubtaskBranch({ taskId: project.id, subtaskId: id }))}
            onMove={(id, parentId, position) => run(() => moveSubtask({ taskId: project.id, subtaskId: id, parentId, position }))}
          />
        </section>
      </section>
      {editorOpen && <ProjectEditor project={project} onClose={() => setEditorOpen(false)} onSave={save} />}
      {pendingDelete && <ProjectDeleteDialog title={project.title} error={error} busy={busy} onClose={() => setPendingDelete(false)} onConfirm={() => void remove()} />}
    </DashboardShell>
  );
}
