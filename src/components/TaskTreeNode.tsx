"use client";

import { IconCheck } from "./icons";
import { MoreMenu } from "./MoreMenu";
import { SubtaskEditor } from "./SubtaskEditor";
import type { Subtask } from "./types";

type Props = {
  node: Subtask; siblingIndex: number; siblingCount: number; busyId: string | null; parentOptions: Subtask[];
  onToggle: (node: Subtask, completed: boolean) => void; onAdd: (node: Subtask) => void; onAddSubmit: (node: Subtask, title: string) => Promise<void>;
  onRename: (node: Subtask, title: string) => Promise<void>; onEdit: (node: Subtask) => void; onCancel: () => void; onDelete: (node: Subtask) => void;
  onMove: (node: Subtask, direction: "up" | "down") => void; onChangeParent: (node: Subtask, parentId: string | null) => void;
};

export function TaskTreeNode(props: Props) {
  const { node, siblingIndex, siblingCount, busyId, parentOptions, onToggle, onAdd, onAddSubmit, onRename, onEdit, onCancel, onDelete, onMove, onChangeParent } = props;
  const leaves = getLeaves(node);
  const completed = leaves.filter((leaf) => leaf.completed).length;
  const checked = completed === leaves.length;
  const isGroup = node.children.length > 0;
  const branchIds = new Set(getBranchNodes(node).map((item) => item.id));
  const parents = parentOptions.filter((parent) => !branchIds.has(parent.id));
  return <li className="tt-node">
    {busyId === `edit-${node.id}` ? <SubtaskEditor initialTitle={node.title} label={`Nuevo nombre de ${node.title}`} onCancel={onCancel} onSave={(title) => onRename(node, title)} />
      : <div className="tt-row" data-find={node.id} data-done={checked} aria-busy={busyId === node.id}>
        <button type="button" className="tt-check" aria-pressed={checked} onClick={() => onToggle(node, !checked)}
          aria-label={`${checked ? "Desmarcar" : "Completar"} ${node.title}${isGroup ? `, ${leaves.length} tareas` : ""}`}>
          {checked ? <IconCheck className="size-4" /> : completed > 0 ? <i /> : null}</button>
        <p className="tt-title">{node.title}{isGroup && <small>{completed} de {leaves.length}</small>}</p>
        <MoreMenu label={`Acciones de ${node.title}`}>
          <button type="button" onClick={() => onAdd(node)}>Dividir en pasos</button>
          <button type="button" onClick={() => onEdit(node)}>Cambiar el nombre</button>
          <button type="button" disabled={siblingIndex === 0} onClick={() => onMove(node, "up")}>Subir</button>
          <button type="button" disabled={siblingIndex === siblingCount - 1} onClick={() => onMove(node, "down")}>Bajar</button>
          {parents.length > 0 && <label>Dentro de<select className="ui-field" value={node.parentId ?? ""} onChange={(event) => onChangeParent(node, event.target.value || null)}>
            <option value="">Ninguna</option>{parents.map((parent) => <option key={parent.id} value={parent.id}>{parent.title}</option>)}</select></label>}
          <button type="button" className="is-danger" onClick={() => onDelete(node)}>Eliminar</button>
        </MoreMenu>
      </div>}
    {(isGroup || busyId === `add-${node.id}`) && <ul className="tt-children">
      {node.children.map((child, index) => <TaskTreeNode key={child.id} {...props} node={child} siblingIndex={index} siblingCount={node.children.length} />)}
      {busyId === `add-${node.id}` && <li><SubtaskEditor label={`Paso nuevo de ${node.title}`} onCancel={onCancel} onSave={(title) => onAddSubmit(node, title)} /></li>}
    </ul>}
  </li>;
}
function getLeaves(node: Subtask): Subtask[] { return node.children.length ? node.children.flatMap(getLeaves) : [node]; }
function getBranchNodes(node: Subtask): Subtask[] { return [node, ...node.children.flatMap(getBranchNodes)]; }
