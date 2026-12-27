"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type ComponentType, type KeyboardEvent, type SVGProps } from "react";
import { createNote } from "@/app/actions/notes";
import { createCaptured } from "@/app/actions/quick-tasks";
import { loadSearchIndex } from "@/app/actions/search";
import { setLook, getLook } from "@/components/appearance/look-store";
import { IconCheck, IconFlag, IconMoon, IconNote, IconPalette, IconPlus, IconRepeat, IconSearch, IconSun, IconTarget, IconWallet } from "@/components/icons";
import { ALL_PLACES } from "@/components/places";
import { describeCapture, deviceClock, readCapture } from "@/components/today/capture-text";
import { nextPalette } from "@/lib/appearance";
import type { Captured } from "@/lib/quick-capture";
import { searchItems, type SearchItem, type SearchKind } from "@/lib/search-logic";
import "./search.css";

type Icon = ComponentType<SVGProps<SVGSVGElement>>;
type Entry = { key: string; icon: Icon; title: string; detail: string; run: () => void };
type Section = { label: string; entries: Entry[] };

const KIND_ICONS: Record<SearchKind, Icon> = {
  QUICK: IconCheck, ROUTINE: IconRepeat, PROJECT: IconTarget, SUBTASK: IconTarget, EVENT: IconFlag, NOTE: IconNote, PAYMENT: IconWallet,
};
const RESULT_LIMIT = 8;
const TASK_TITLE_LIMIT = 120;
const FIND_TIMEOUT_MS = 4000;

const isTyping = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

/** Waits for the page that holds the item, then brings it into view and lights it up for a moment. */
function pointAt(id: string, href: string) {
  const start = performance.now();
  function look() {
    // The page being left may hold the same item.
    const arrived = `${location.pathname}${location.search}` === href;
    const found = !arrived ? undefined : [...document.querySelectorAll<HTMLElement>(`[data-find="${CSS.escape(id)}"]`)].find((element) => element.getClientRects().length > 0);
    if (!found) {
      if (performance.now() - start < FIND_TIMEOUT_MS) requestAnimationFrame(look);
      return;
    }
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    found.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
    const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent");
    found.animate([{ outline: `3px solid ${accent}`, outlineOffset: "3px" }, { outline: `3px solid ${accent}`, outlineOffset: "3px", offset: 0.75 }, { outline: "3px solid transparent", outlineOffset: "3px" }], 2200);
  }
  requestAnimationFrame(look);
}

/** Finds anything by name, goes anywhere and writes things down, all from the keyboard. */
export function SearchPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    function onKeyDown(event: globalThis.KeyboardEvent) {
      const isCombo = (event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "k";
      const isSlash = event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey && !isTyping(event.target);
      if (event.repeat || event.defaultPrevented || (!isCombo && !isSlash)) return;
      const other = [...document.querySelectorAll("dialog[open], [role=dialog], [role=alertdialog]")].some((element) => element !== dialogRef.current);
      if (other) return;
      event.preventDefault();
      onOpenChange(true);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onOpenChange]);

  return <dialog ref={dialogRef} className="sp" aria-label="Buscar en Taskit" data-lenis-prevent onClose={() => onOpenChange(false)}
    onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
    {open && <Palette onClose={() => onOpenChange(false)} />}
  </dialog>;
}

function Palette({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<SearchItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState(0);
  const [status, setStatus] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let current = true;
    loadSearchIndex().then((found) => { if (current) setItems(found); }, () => { if (current) setFailed(true); });
    return () => { current = false; };
  }, []);

  const text = query.trim();

  function go(href: string, id?: string) {
    onClose();
    router.push(href);
    if (id) pointAt(id, href);
  }

  async function save(action: () => Promise<unknown>, done: string) {
    if (saving) return;
    setSaving(true);
    setStatus("");
    try {
      await action();
      setQuery("");
      setActive(0);
      setStatus(done);
      router.refresh();
    } catch {
      setStatus("No pudimos guardarlo. Inténtalo de nuevo.");
    } finally {
      setSaving(false);
      inputRef.current?.focus();
    }
  }

  function creations(): Entry[] {
    const read = readCapture(text);
    const { today, timezone } = deviceClock();
    const captured: Captured = read.kind === "TASK" ? { ...read, dateKey: read.dateKey ?? today } : read;
    const isRoutine = captured.kind === "ROUTINE";
    return [
      ...(captured.title && captured.title.length <= TASK_TITLE_LIMIT ? [{
        key: "new-task", icon: IconPlus, title: `${isRoutine ? "Crear la rutina" : "Apuntar la tarea"} «${captured.title}»`, detail: describeCapture(captured),
        run: () => void save(() => createCaptured({ items: [captured], timezone }), `${isRoutine ? "Rutina creada" : "Tarea apuntada"}: ${captured.title}, ${describeCapture(captured)}.`),
      }] : []),
      {
        key: "new-note", icon: IconNote, title: `Clavar la nota «${text}»`, detail: "en el corcho",
        run: () => void save(() => createNote({ text }), "Nota clavada en el corcho."),
      },
    ];
  }

  const places = ALL_PLACES.map((place): Entry => ({ key: place.href, icon: place.icon, title: place.label, detail: "", run: () => go(place.href) }));
  const looks: Entry[] = [
    { key: "color", icon: IconPalette, title: "Cambiar el color", detail: "", run: () => setLook({ palette: nextPalette(getLook().palette) }) },
    { key: "dark", icon: IconMoon, title: "Modo oscuro", detail: "", run: () => setLook({ mode: "dark" }) },
    { key: "light", icon: IconSun, title: "Modo claro", detail: "", run: () => setLook({ mode: "light" }) },
  ];
  const sections: Section[] = (text ? [
    { label: "Encontrado", entries: searchItems(items ?? [], text, RESULT_LIMIT).map((item) => ({
      key: `${item.kind}-${item.id}`, icon: KIND_ICONS[item.kind], title: item.title, detail: item.detail, run: () => go(item.href, item.id),
    })) },
    { label: "Ir a", entries: searchItems([...places, ...looks], text) },
    { label: "Crear", entries: creations() },
  ] : [{ label: "Ir a", entries: places }, { label: "Apariencia", entries: looks }]).filter((section) => section.entries.length > 0);
  const entries = sections.flatMap((section) => section.entries);
  const selected = Math.min(active, entries.length - 1);
  const optionId = (index: number) => `${listId}-${index}`;

  function select(index: number) {
    setActive(index);
    document.getElementById(optionId(index))?.scrollIntoView({ block: "nearest" });
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      select((selected + (event.key === "ArrowDown" ? 1 : -1) + entries.length) % entries.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      entries[selected]?.run();
    }
  }

  return <>
    <div className="sp-field">
      <IconSearch className="size-5" aria-hidden="true" />
      <input ref={inputRef} autoFocus role="combobox" aria-expanded="true" aria-controls={listId} aria-activedescendant={optionId(selected)} aria-autocomplete="list"
        aria-label="Buscar, ir o apuntar" placeholder="Busca algo o apunta una tarea" value={query} maxLength={300} autoComplete="off" spellCheck={false}
        onChange={(event) => { setQuery(event.target.value); setActive(0); setStatus(""); }} onKeyDown={onKeyDown} />
      <button type="button" className="sp-close" onClick={onClose}>Cerrar</button>
    </div>
    <p className="sp-status" role="status">{status || (failed ? "No pudimos cargar tus cosas. Puedes ir a una pantalla o apuntar." : text && items === null ? "Buscando…" : "")}</p>
    <div className="sp-list" id={listId} role="listbox" aria-label="Resultados">
      {sections.map((section, sectionIndex) => {
        const offset = sections.slice(0, sectionIndex).reduce((sum, { entries: before }) => sum + before.length, 0);
        return <div key={section.label} role="group" aria-label={section.label}>
          <p aria-hidden="true">{section.label}</p>
          {section.entries.map((entry, position) => {
            const index = offset + position;
            return <div key={entry.key} id={optionId(index)} role="option" aria-selected={index === selected} aria-disabled={saving || undefined} className="sp-option"
              onPointerMove={() => { if (index !== selected) setActive(index); }} onClick={entry.run}>
              <entry.icon className="size-5" aria-hidden="true" /><span>{entry.title}</span>{entry.detail && <small>{entry.detail}</small>}
            </div>;
          })}
        </div>;
      })}
    </div>
  </>;
}
