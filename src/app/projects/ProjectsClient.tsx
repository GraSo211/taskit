"use client";

import { useState, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createTask, deleteProject } from "@/app/actions/tasks";
import { DashboardShell } from "@/components/DashboardShell";
import { IconCalendar, IconHistory, IconHome, IconTarget, IconWallet } from "@/components/icons";
import { signOut } from "@/lib/auth-client";
import type { ProjectSummary } from "@/lib/dal";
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
  const navItems = [
    { label: "Resumen", href: "/", active: false, icon: <IconHome className="size-5" /> },
    { label: "Diarias", href: "/daily", active: false, icon: <IconCalendar className="size-5" /> },
    { label: "Semanales", href: "/weekly", active: false, icon: <IconCalendar className="size-5" /> },
    { label: "Proyectos", href: "/projects", active: true, icon: <IconTarget className="size-5" /> },
    { label: "Eventos", href: "/events", active: false, icon: <IconCalendar className="size-5" /> },
    { label: "Pagos", href: "/pagos", active: false, icon: <IconWallet className="size-5" /> },
    { label: "Historial", href: "/history", active: false, icon: <IconHistory className="size-5" /> },
  ];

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
    <DashboardShell userName={data.user.name} navItems={navItems} onSignOut={logout} onCreate={() => setEditorOpen(true)} createLabel="Nuevo proyecto" heading="Proyectos" description="Un espacio para avanzar, paso a paso, en lo que quieres construir.">
      <section className="projects-view ui-enter" aria-labelledby="projects-section-title">
        <div className="vw-section-heading">
          <div>
            <p className="ui-label vw-eyebrow">A tu ritmo</p>
            <h2 id="projects-section-title">Tus proyectos</h2>
            <p>Reúne aquí los pasos que te acercan a cada objetivo.</p>
          </div>
          <span className="ui-chip">{data.projects.length} {data.projects.length === 1 ? "proyecto" : "proyectos"}</span>
        </div>
        {error && !pendingDelete && <p className="vw-state-message" role="alert">{error}</p>}
        {data.projects.length ? (
          <div className="project-grid">
            {data.projects.map((project, index) => {
              const { completed, target, percentage, isComplete } = project.progress;
              const status = target === 0 ? "Sin tareas" : isComplete ? "Completo" : "En curso";
              return (
                <article className="ui-card project-card" key={project.id} style={{ "--project-index": index } as CSSProperties}>
                  <header className="project-card-header">
                    <div className="project-card-title">
                      <p className="ui-label vw-eyebrow">Proyecto</p>
                      <h3 className="display-type">{project.title}</h3>
                    </div>
                    <details className="project-menu">
                      <summary aria-label={`Acciones para ${project.title}`}><span aria-hidden="true">···</span></summary>
                      <div className="project-menu-popover">
                        <Link href={`/projects/${project.id}?edit=true`}>Editar</Link>
                        <button type="button" className="is-danger" onClick={(event) => { event.currentTarget.closest("details")?.removeAttribute("open"); setError(""); setPendingDelete(project); }}>Eliminar</button>
                      </div>
                    </details>
                  </header>
                  {project.description && <p className="project-card-description">{project.description}</p>}
                  <div className="project-card-meta">
                    <span className={`ui-chip ${isComplete ? "project-chip-complete" : target ? "project-chip-active" : ""}`}>{status}</span>
                    <span>Desde el {startDateLabel(project.startDate)}</span>
                  </div>
                  <div className="project-progress" aria-label={`Progreso: ${completed} de ${target} tareas, ${percentage}%`}>
                    <div className="project-progress-copy"><span>Progreso</span><strong>{completed}<span> / {target}</span></strong></div>
                    <div className="project-progress-track" role="progressbar" aria-valuenow={percentage} aria-valuemin={0} aria-valuemax={100} aria-label="Tareas completadas"><span style={{ width: `${Math.min(100, Math.max(0, percentage))}%` }} /></div>
                    <p>{percentage}% completado</p>
                  </div>
                  <footer className="project-card-footer">
                    <Link className="ui-button-ghost project-open-link" href={`/projects/${project.id}`}>Abrir proyecto <span aria-hidden="true">↗</span></Link>
                  </footer>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="ui-card vw-empty project-empty">
            <span className="project-empty-mark" aria-hidden="true">↗</span>
            <p className="ui-label vw-eyebrow">Un primer paso</p>
            <h2 className="display-type">Todavía no hay proyectos.</h2>
            <p>Empieza por algo que te importe. Después, podrás dividirlo en pasos pequeños.</p>
            <button type="button" className="ui-button" onClick={() => setEditorOpen(true)}>Crear primer proyecto</button>
          </div>
        )}
      </section>
      {editorOpen && <ProjectEditor onClose={() => setEditorOpen(false)} onSave={save} />}
      {pendingDelete && <ProjectDeleteDialog title={pendingDelete.title} error={error} busy={busy} onClose={() => setPendingDelete(null)} onConfirm={() => void remove()} />}
    </DashboardShell>
  );
}
