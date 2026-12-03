"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { addSubtask, deleteProject, deleteSubtaskBranch, moveSubtask, renameSubtask, setSubtaskCompletion, updateTask } from "@/app/actions/tasks";
import { DashboardShell } from "@/components/DashboardShell";
import { TaskTree } from "@/components/TaskTree";
import { IconCalendar, IconHistory, IconHome, IconTarget, IconWallet } from "@/components/icons";
import { signOut } from "@/lib/auth-client";
import type { ProjectDetail } from "@/lib/dal";
import { ProjectDeleteDialog } from "../ProjectDeleteDialog";
import { ProjectEditor } from "../ProjectEditor";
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
  const navItems = [
    { label: "Resumen", href: "/", active: false, icon: <IconHome className="size-5" /> },
    { label: "Diarias", href: "/daily", active: false, icon: <IconCalendar className="size-5" /> },
    { label: "Semanales", href: "/weekly", active: false, icon: <IconCalendar className="size-5" /> },
    { label: "Proyectos", href: "/projects", active: true, icon: <IconTarget className="size-5" /> },
    { label: "Eventos", href: "/events", active: false, icon: <IconCalendar className="size-5" /> },
    { label: "Pagos", href: "/pagos", active: false, icon: <IconWallet className="size-5" /> },
    { label: "Historial", href: "/history", active: false, icon: <IconHistory className="size-5" /> },
  ];
  const { completed, target, percentage, isComplete } = project.progress;
  const status = target === 0 ? "Sin tareas" : isComplete ? "Completo" : "En curso";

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
    <DashboardShell userName={data.user.name} navItems={navItems} onSignOut={logout} heading={project.title} description={project.description || "Un paso cada vez. Aquí puedes ordenar el camino."}>
      <section className="project-detail-view ui-enter" aria-label={`Proyecto ${project.title}`} aria-busy={busy}>
        <div className="project-detail-topline"><Link href="/projects" className="project-back-link">← Proyectos</Link><span className="project-detail-date">Desde el {new Intl.DateTimeFormat("es-ES", { dateStyle: "long" }).format(new Date(`${project.startDate}T00:00:00`))}</span></div>
        <header className="project-detail-header">
          <div className="project-detail-actions">
            <button type="button" className="ui-button-ghost" onClick={() => setEditorOpen(true)}>Editar</button>
            <button type="button" className="ui-button-ghost vw-danger-action" onClick={() => { setError(""); setPendingDelete(true); }}>Eliminar proyecto</button>
          </div>
        </header>
        <div className="ui-card project-detail-progress">
          <div className="project-detail-progress-copy">
            <div><p className="ui-label vw-eyebrow">Avance</p><p className="project-detail-count"><strong>{completed}</strong><span> / {target} tareas</span></p></div>
            <span className={`ui-chip ${isComplete ? "project-chip-complete" : target ? "project-chip-active" : ""}`}>{status}</span>
          </div>
          <div className="project-progress-track" role="progressbar" aria-valuenow={percentage} aria-valuemin={0} aria-valuemax={100} aria-label="Tareas completadas"><span style={{ width: `${Math.min(100, Math.max(0, percentage))}%` }} /></div>
          <p className="project-progress-caption">{percentage}% completado</p>
        </div>
        {error && !pendingDelete && <p className="vw-state-message" role="alert">{error}</p>}
        {busy && <p className="project-saving" aria-live="polite">Guardando…</p>}
        <section className="ui-card project-task-panel" aria-labelledby="project-tasks-title">
          <div className="vw-section-heading">
            <div><p className="ui-label vw-eyebrow">El camino</p><h2 id="project-tasks-title">Tareas del proyecto</h2><p>Añade tareas y ordénalas como te resulte natural.</p></div>
          </div>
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
