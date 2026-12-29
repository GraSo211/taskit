import { addSubtask, createTask, setSubtaskCompletion } from "@/app/actions/tasks";
import { getProjectsData, type ProjectSummary } from "@/lib/dal";
import type { SubtaskTreeNode } from "@/lib/subtask-logic";

// The lists that are kept by voice, such as the shopping one, are projects:
// each thing is a subtask, so they are also seen and edited in Proyectos.

const DEFAULT_LIST = "Compras";
const MAX_ITEMS = 40;

export type ListRequest = { op: "read" | "add" | "done" | "undo"; list: string; items: readonly string[] };
type Entry = { id: string; title: string; completed: boolean };

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

function matching<T extends { title: string }>(options: readonly T[], wanted: string): T[] {
  const name = plain(wanted);
  const exact = options.filter((option) => plain(option.title) === name);
  return exact.length ? exact : options.filter((option) => plain(option.title).includes(name));
}

/** What can be ticked: a subtask with others inside is done when they are. */
function entries(nodes: readonly SubtaskTreeNode[]): Entry[] {
  return nodes.flatMap((node) => (node.children.length ? entries(node.children) : [node]));
}

function lines(items: readonly { title: string }[]): string[] {
  const rest = items.length - MAX_ITEMS;
  return [...items.slice(0, MAX_ITEMS).map((item) => `- ${item.title}`), ...(rest > 0 ? [`(y ${rest} más)`] : [])];
}

function findList(projects: readonly ProjectSummary[], wanted: string): ProjectSummary | null {
  const matches = matching(projects, wanted);
  if (matches.length > 1) throw new Error(`Hay varias listas parecidas:\n${lines(matches).join("\n")}`);
  return matches[0] ?? null;
}

async function add(list: ProjectSummary | null, request: ListRequest, day: { startDate: string; timezone: string }): Promise<string> {
  const name = list?.title ?? (request.list || DEFAULT_LIST);
  const existing = list ? entries(list.subtasks) : [];
  const added: string[] = [];
  const repeated: string[] = [];
  const fresh: string[] = [];
  for (const title of request.items) {
    const same = existing.find((entry) => plain(entry.title) === plain(title));
    if (fresh.some((other) => plain(other) === plain(title)) || (same && !same.completed)) {
      repeated.push(title);
    } else if (list && same) {
      // Bought before: it is needed again.
      await setSubtaskCompletion({ taskId: list.id, subtaskId: same.id, completed: false });
      added.push(same.title);
    } else {
      fresh.push(title);
      added.push(title);
    }
  }
  if (!list) {
    await createTask({ type: "PROJECT", title: name, ...day, subtasks: fresh.map((title) => ({ title })) });
  } else {
    for (const title of fresh) await addSubtask({ taskId: list.id, title });
  }
  return [
    ...(added.length ? [`Agregado a ${name}: ${added.join(", ")}`] : []),
    ...(repeated.length ? [`Ya estaba en ${name}: ${repeated.join(", ")}`] : []),
  ].join("\n");
}

async function tick(list: ProjectSummary, request: ListRequest): Promise<string> {
  const completed = request.op === "done";
  const candidates = entries(list.subtasks).filter((entry) => entry.completed !== completed);
  const chosen = new Map<string, Entry>();
  const problems: string[] = [];
  for (const wanted of request.items) {
    const matches = wanted === "*" ? candidates : matching(candidates, wanted);
    if (wanted !== "*" && matches.length > 1) {
      problems.push(`Hay varias parecidas a ${wanted}: ${matches.map((entry) => entry.title).join(", ")}`);
    } else if (!matches.length) {
      problems.push(wanted === "*" ? "No había nada para cambiar" : `No encontré ${wanted}`);
    } else {
      for (const entry of matches) chosen.set(entry.id, entry);
    }
  }
  for (const entry of chosen.values()) await setSubtaskCompletion({ taskId: list.id, subtaskId: entry.id, completed });
  const left = entries(list.subtasks).filter((entry) => (chosen.has(entry.id) ? !completed : !entry.completed));
  return [
    ...(chosen.size ? [`${completed ? "Tachado" : "Vuelve a faltar"} en ${list.title}: ${[...chosen.values()].map((entry) => entry.title).join(", ")}`] : []),
    ...problems,
    left.length ? `Quedan ${left.length}` : "No queda nada pendiente",
  ].join("\n");
}

export async function runListCommand(request: ListRequest, day: { startDate: string; timezone: string }): Promise<string> {
  const { projects } = await getProjectsData();
  if (request.op === "read" && !request.list) {
    if (!projects.length) return "Todavía no hay listas";
    return ["Listas:", ...projects.map((project) => `- ${project.title}: ${entries(project.subtasks).filter((entry) => !entry.completed).length} pendientes`)].join("\n");
  }
  const list = findList(projects, request.list || DEFAULT_LIST);
  if (request.op !== "read" && !request.items.length) throw new Error("Falta decir qué");
  if (request.op === "add") return add(list, request, day);
  if (!list) throw new Error(`No hay una lista ${request.list || DEFAULT_LIST}`);
  if (request.op !== "read") return tick(list, request);
  const pending = entries(list.subtasks).filter((entry) => !entry.completed);
  return pending.length ? [`Falta en ${list.title}:`, ...lines(pending)].join("\n") : `En ${list.title} no falta nada`;
}
