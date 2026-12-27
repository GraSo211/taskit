export type TaskKind = "ROUTINE" | "PROJECT";
export type Subtask = { id: string; parentId: string | null; title: string; position: number; completed: boolean; children: Subtask[] };
export type Task = { id: string; title: string; note?: string; time?: string; done?: boolean; tag?: string; type?: TaskKind; subtasks?: Subtask[] };
