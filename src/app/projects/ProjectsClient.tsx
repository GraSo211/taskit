"use client";

import { useState, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createTask, deleteProject } from "@/app/actions/tasks";
import { DashboardShell } from "@/components/DashboardShell";
import { MoreMenu } from "@/components/MoreMenu";
import { signOut } from "@/lib/auth-client";
import type { ProjectSummary } from "@/lib/dal";
import { NOTE_COLORS } from "@/lib/personal-types";
import { ProjectEditor } from "./ProjectEditor";
import { ProjectDeleteDialog } from "./ProjectDeleteDialog";
import "@/app/views.css";
import "./projects.css";

type Data = { user: { id: string; name: string; email: string; image: string | null }; projects: ProjectSummary[] };

function startDateLabel(date: string) {
  return new Intl.DateTimeFormat("es-ES", { dateStyle: "long" }).format(new Date(`${date}T00:00:00`));
}

export default function ProjectsClient({ data }: { data: Data }) {
  const router = useRouter();
  const [editorOpen, setEditorOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<ProjectSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(values: { title: string; description: string; startDate: string; reminderTime: string; timezone: string }) {
    await createTask({ ...values, reminderTime: values.reminderTime || null, type: "PROJECT", subtasks: [] });
    setEditorOpen(false);
    router.refresh();
  }

  async function remove() {
    if (!pendingDelete) return;
    setBusy(true);
    setError("");
    try {
      await deleteProject({ taskId: pendingDelete.id });
      setPendingDelete(null);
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
    <DashboardShell userName={data.user.name} onSignOut={logout} onCreate={() => setEditorOpen(true)} createLabel="Nuevo proyecto" heading="Proyectos" description="Cada carpeta guarda los pasos de algo más grande.">
      <section className="projects-view ui-enter" aria-label="Tus proyectos">
        {error && !pendingDelete && <p className="vw-state-message" role="alert">{error}</p>}
        {data.projects.length ? (
          <ul className="pj-grid">
            {data.projects.map((project, index) => {
              const { completed, target, percentage, isComplete } = project.progress;
              return <li key={project.id} className="pj" data-complete={target > 0 && isComplete} style={{ "--folder": `var(--note-${NOTE_COLORS[index % NOTE_COLORS.length]})` } as CSSProperties}>
                <span className="pj-sheet" aria-hidden="true" />
                <article className="pj-front">
                  <h2><Link href={`/projects/${project.id}`}>{project.title}</Link></h2>
                  {project.description && <p className="pj-text">{project.description}</p>}
                  <div className="pj-foot">
                    <p>{target === 0 ? "Todavía sin tareas" : isComplete ? "Terminado" : `${completed} de ${target} tareas`}</p>
                    {target > 0 && <div className="pj-bar" role="progressbar" aria-valuenow={percentage} aria-valuemin={0} aria-valuemax={100} aria-label={`Avance de ${project.title}`}><i style={{ width: `${Math.min(100, Math.max(0, percentage))}%` }} /></div>}
                    <p className="pj-date">Desde el {startDateLabel(project.startDate)}</p>
                  </div>
                  <MoreMenu label={`Acciones para ${project.title}`}>
                      <Link href={`/projects/${project.id}?edit=true`}>Editar</Link>
                      <button type="button" className="is-danger" onClick={() => { setError(""); setPendingDelete(project); }}>Eliminar</button>
                    </MoreMenu>
                </article>
              </li>;
            })}
          </ul>
        ) : (
          <div className="pj-empty">
            <h2>Empieza por algo que te importe</h2>
            <p>Un proyecto es una carpeta con sus tareas. Después puedes dividirlas en pasos más pequeños.</p>
            <button type="button" className="ui-button" onClick={() => setEditorOpen(true)}>Crear el primero</button>
          </div>
        )}
      </section>
      {editorOpen && <ProjectEditor onClose={() => setEditorOpen(false)} onSave={save} />}
      {pendingDelete && <ProjectDeleteDialog title={pendingDelete.title} error={error} busy={busy} onClose={() => setPendingDelete(null)} onConfirm={() => void remove()} />}
    </DashboardShell>
  );
}
