import type { ReactNode } from "react";
import type { Phase, SceneName } from "@/lib/appearance";
import { AppearanceKeeper } from "./appearance/AppearancePanel";
import { Scene } from "./scene/Scene";
import "./message-page.css";

/** A whole page for when the one asked for cannot be shown. */
export function MessagePage({ scene, phase, title, children }: { scene: SceneName; phase: Phase; title: string; children: ReactNode }) {
  return <main className="mp">
    <div className="mp-card">
      <div className="mp-scene"><Scene scene={scene} phase={phase} done={0} total={1} /></div>
      <div className="mp-text"><h1>{title}</h1>{children}</div>
    </div>
    {/* Next draws these pages on the device, where the script of the layout does not run. */}
    <AppearanceKeeper />
  </main>;
}
