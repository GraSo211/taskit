"use client";

import { useEffect, useRef, useState } from "react";
import { Scene } from "@/components/scene/Scene";
import { IconClock, IconMoon, IconPalette, IconSun } from "@/components/icons";
import {
  MODES, MODE_LABELS, nextPalette, PALETTES, PALETTE_LABELS, SCENES, SCENE_LABELS, type Mode, type Palette,
} from "@/lib/appearance";
import { getLook, paintLook, setLook, syncBrowserBar, useLook } from "./look-store";
import "./appearance.css";

const modeIcons: Record<Mode, typeof IconSun> = { auto: IconClock, light: IconSun, dark: IconMoon };

function isTyping(target: EventTarget | null) {
  return target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
}

/** Keeps the page in step with the hour, and changes color with the T key. */
export function AppearanceKeeper() {
  const [previous, setPrevious] = useState<Palette | null>(null);
  const look = useLook();

  useEffect(() => {
    paintLook();
    syncBrowserBar();
    const timer = setInterval(paintLook, 60_000);
    function onKeyDown(event: KeyboardEvent) {
      if (event.key.toLowerCase() !== "t" || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      if (event.defaultPrevented || isTyping(event.target)) return;
      const { palette } = getLook();
      setPrevious(palette);
      setLook({ palette: nextPalette(palette) });
    }
    window.addEventListener("keydown", onKeyDown);
    return () => { clearInterval(timer); window.removeEventListener("keydown", onKeyDown); };
  }, []);

  useEffect(() => {
    if (previous === null) return;
    const timer = setTimeout(() => setPrevious(null), 5000);
    return () => clearTimeout(timer);
  }, [previous, look.palette]);

  return <div className="ap-toast-region" role="status">
    {previous !== null && <p className="ap-toast">
      <span>Color: <strong>{PALETTE_LABELS[look.palette]}</strong></span>
      <button type="button" onClick={() => { setLook({ palette: previous }); setPrevious(null); }}>Deshacer</button>
    </p>}
  </div>;
}

export function AppearanceButton({ label = false }: { label?: boolean }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className={label ? "nav-link ap-open" : "ap-open-icon"} aria-haspopup="dialog" aria-label={label ? undefined : "Apariencia"}
      onClick={() => { setOpen(true); dialogRef.current?.showModal(); }}>
      <span className="nav-link-icon" aria-hidden="true"><IconPalette /></span>
      {label && <span className="nav-link-label">Apariencia</span>}
    </button>
    <dialog ref={dialogRef} className="ap-dialog" aria-labelledby={label ? "ap-title" : "ap-title-mobile"} onClose={() => setOpen(false)}
      onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
      {open && <AppearanceForm titleId={label ? "ap-title" : "ap-title-mobile"} onClose={() => dialogRef.current?.close()} />}
    </dialog>
  </>;
}

function AppearanceForm({ titleId, onClose }: { titleId: string; onClose: () => void }) {
  const look = useLook();
  return <div className="ap-form">
    <header><h2 id={titleId}>Apariencia</h2><button type="button" className="ui-button-ghost" onClick={onClose}>Listo</button></header>

    <fieldset>
      <legend>Luz</legend>
      <div className="ap-modes">{MODES.map((mode) => {
        const Icon = modeIcons[mode];
        return <label key={mode}><input type="radio" name={`${titleId}-mode`} checked={look.mode === mode} onChange={() => setLook({ mode })} />
          <Icon className="size-5" />{MODE_LABELS[mode]}</label>;
      })}</div>
    </fieldset>

    <fieldset>
      <legend>Color</legend>
      <div className="ap-palettes">{PALETTES.map((palette) => <label key={palette}>
        <input type="radio" name={`${titleId}-palette`} checked={look.palette === palette} onChange={() => setLook({ palette })} />
        <i data-swatch={palette} aria-hidden="true" />{PALETTE_LABELS[palette]}
      </label>)}</div>
      <p className="ap-hint">Con la tecla <kbd>T</kbd> pasas al siguiente color desde cualquier pantalla.</p>
    </fieldset>

    <fieldset>
      <legend>Paisaje de Hoy</legend>
      <div className="ap-scenes">{SCENES.map((scene) => <label key={scene}>
        <input type="radio" name={`${titleId}-scene`} checked={look.scene === scene} onChange={() => setLook({ scene })} />
        <span className="ap-scene"><Scene scene={scene} phase={scene === "cielo" || scene === "pueblo" ? "noche" : "mediodia"} done={5} total={7} still /></span>
        {SCENE_LABELS[scene]}
      </label>)}</div>
    </fieldset>
  </div>;
}
