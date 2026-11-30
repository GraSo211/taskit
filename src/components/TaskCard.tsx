import { IconCheck } from "./icons";
import { SubtaskList } from "./SubtaskList";
import type { Task } from "./types";

type TaskCardProps = { task: Task; onToggle?: (id: string) => void; onEdit?: () => void; onDelete?: () => void; disabled?: boolean; disabledReason?: string; onSubtaskToggle?: (subtaskId: string, completed: boolean) => Promise<void>; onSubtaskAdd?: (parentId: string | null, title: string) => Promise<void>; onSubtaskRename?: (subtaskId: string, title: string) => Promise<void>; onSubtaskDelete?: (subtaskId: string) => Promise<void>; onSubtaskMove?: (subtaskId: string, parentId: string | null, position: number) => Promise<void> };

export function TaskCard({ task, onToggle, onEdit, onDelete, disabled = false, disabledReason, onSubtaskToggle, onSubtaskAdd, onSubtaskRename, onSubtaskDelete, onSubtaskMove }: TaskCardProps) {
  const isProject = task.type === "PROJECT";
  return <article className="task-card min-w-0 rounded-[var(--radius-md)] border border-[color:var(--line)] bg-[color:var(--surface)] px-3 py-3 transition-colors duration-200 hover:border-[color:var(--line-strong)] sm:px-5">
    <div className="flex items-center gap-3 sm:gap-4">
      {!isProject && <button type="button" onClick={() => onToggle?.(task.id)} disabled={disabled} aria-label={disabled ? `${task.title}: ${disabledReason || "no disponible"}` : task.done ? `Marcar ${task.title} como pendiente` : `Completar ${task.title}`} aria-pressed={task.done} title={disabled ? disabledReason : undefined} className={`grid size-11 shrink-0 place-items-center rounded-full border transition ${task.done ? "border-[color:var(--accent)] bg-[color:var(--accent)] text-[color:var(--canvas)]" : "border-[color:var(--line-strong)] text-transparent hover:border-[color:var(--accent-soft)] hover:bg-[color:var(--surface-raised)]"} disabled:cursor-not-allowed disabled:opacity-35`}><IconCheck className="size-4" /></button>}
      <div className="min-w-0 flex-1 py-2"><p className={`text-base leading-6 sm:text-lg ${task.done ? "text-[color:var(--text-muted)] line-through" : "text-[color:var(--text-primary)]"}`}>{task.title}</p>{task.note && <p className="mt-1 truncate text-sm leading-5 text-[color:var(--text-secondary)]">{task.note}</p>}</div>
      <div className="task-meta flex shrink-0 items-center gap-3">{task.tag && <span className="max-w-[7rem] text-right text-xs leading-4 text-[color:var(--accent)] sm:max-w-none sm:text-sm">{task.tag}</span>}{task.time && <time className="shrink-0 text-sm text-[color:var(--text-secondary)]">{task.time}</time>}<button type="button" onClick={onEdit} className="ghost-link min-h-11 shrink-0 rounded-xl px-3 text-sm underline underline-offset-4 hover:bg-[color:var(--surface-raised)]">Editar</button>{onDelete && <button type="button" onClick={onDelete} aria-label={`Eliminar ${task.title}`} className="ghost-link min-h-11 shrink-0 rounded-xl px-3 text-sm underline underline-offset-4 hover:bg-[color:var(--surface-raised)]">Eliminar</button>}</div>
    </div>
    {isProject && task.subtasks && onSubtaskToggle && onSubtaskAdd && onSubtaskRename && onSubtaskDelete && onSubtaskMove && <SubtaskList taskId={task.id} taskTitle={task.title} subtasks={task.subtasks} onToggle={onSubtaskToggle} onAdd={onSubtaskAdd} onRename={onSubtaskRename} onDelete={onSubtaskDelete} onMove={onSubtaskMove} />}
  </article>;
}
