import { useId, type ReactNode } from "react";
import type { Phase, SceneName } from "@/lib/appearance";
import "./scene.css";

/** How many things can grow in a scene; a longer day shares them out. */
const MAX_SLOTS = 12;
const CENTER = 600;

type Slot = { x: number; index: number; open: boolean };

/** Fills from the middle outwards, so a phone, which only sees the middle, misses nothing. */
function slotsFor(done: number, total: number): Slot[] {
  const count = Math.min(MAX_SLOTS, Math.max(total, 0));
  // At least one opens with the first task, and the last one waits for the last task.
  const open = total === 0 || done <= 0 ? 0 : done >= total ? count : Math.max(1, Math.min(count - 1, Math.round((done / total) * count)));
  const gap = Math.min(64, 460 / Math.max(1, count));
  return Array.from({ length: count }, (_, index) => ({ index, open: index < open }))
    .map(({ index, open: isOpen }) => ({
      index, open: isOpen, x: CENTER + (index % 2 ? 1 : -1) * Math.ceil(index / 2) * gap + (count % 2 ? 0 : -gap / 2),
    }));
}

/** Which ink reads well on top of the scene's sky. */
export function sceneInk(scene: SceneName, phase: Phase): "light" | "dark" {
  if (scene === "arrecife" || scene === "cielo" || scene === "estanque") return "light";
  return phase === "manana" || phase === "mediodia" ? "dark" : "light";
}

type SceneProps = { scene: SceneName; phase: Phase; done: number; total: number; still?: boolean };

/** Decorative landscape that fills in as the day gets done. Its meaning is always written next to it. */
export function Scene({ scene, phase, done, total, still = false }: SceneProps) {
  const id = useId();
  const Drawing = drawings[scene];
  return <svg className="scene" data-still={still || undefined} viewBox="0 0 1200 420" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
    <Drawing id={id} phase={phase} slots={slotsFor(done, total)} />
  </svg>;
}

type DrawingProps = { id: string; phase: Phase; slots: Slot[] };

function Gradient({ id, stops, radial = false, ...rest }: { id: string; stops: Array<[string, string, number?]>; radial?: boolean; x2?: string; y2?: string }) {
  const children = stops.map(([offset, color, opacity]) => <stop key={offset} offset={offset} stopColor={color} stopOpacity={opacity} />);
  return radial ? <radialGradient id={id}>{children}</radialGradient> : <linearGradient id={id} x1="0" y1="0" x2="0" y2="1" {...rest}>{children}</linearGradient>;
}

function Grow({ slot, y, scale = 1, children }: { slot: Slot; y: number; scale?: number; children: ReactNode }) {
  return <g transform={`translate(${slot.x} ${y}) scale(${scale})`}>
    <g key={slot.open ? "open" : "closed"} className={slot.open ? "scene-pop" : undefined}>{children}</g>
  </g>;
}

function Pine({ x, y, s = 1, color, shade }: { x: number; y: number; s?: number; color: string; shade: string }) {
  return <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-3 0h6v12h-6Z" fill={shade} />
    <path d="M0-78C6-60 14-50 20-46c-5 1-7 1-9 0 6 11 13 18 19 21-6 2-10 2-13 1 5 10 12 17 20 22-20 6-54 6-74 0 8-5 15-12 20-22-3 1-7 1-13-1 6-3 13-10 19-21-2 1-4 1-9 0 6-4 14-14 20-32Z" fill={color} />
    <path d="M0-78C6-60 14-50 20-46c-5 1-7 1-9 0 6 11 13 18 19 21-6 2-10 2-13 1 5 10 12 17 20 22-10 3-23 4.5-37 4.5Z" fill={shade} opacity=".45" />
  </g>;
}

function Cloud({ x, y, s = 1, color, shade, slow }: { x: number; y: number; s?: number; color: string; shade: string; slow?: boolean }) {
  return <g transform={`translate(${x} ${y}) scale(${s})`}><g className={slow ? "scene-drift scene-slow" : "scene-drift"}>
    <path d="M-78 18c-16 0-24-9-24-19 0-11 10-19 22-18 3-17 18-28 35-26 10-15 36-20 52-5 10-7 28-6 35 8 18-3 34 8 34 25 14 0 24 8 24 18s-9 17-22 17Z" fill={color} />
    <path d="M-78 18c-16 0-24-9-24-19 10 9 28 11 44 7 14 8 38 9 54 1 18 9 44 8 58-2 14 5 32 3 46-4 0 10-9 17-22 17Z" fill={shade} />
  </g></g>;
}

function Moon({ x, y, r = 24, id, color = "#FFF4D2" }: { x: number; y: number; r?: number; id: string; color?: string }) {
  return <g>
    <circle cx={x} cy={y} r={r * 3.4} fill={`url(#${id}-glow)`} />
    <circle cx={x} cy={y} r={r} fill={color} />
    <circle cx={x - r * .3} cy={y - r * .25} r={r * .2} fill="#E7D7A8" opacity=".6" />
    <circle cx={x + r * .32} cy={y + r * .3} r={r * .14} fill="#E7D7A8" opacity=".6" />
    <circle cx={x + r * .15} cy={y - r * .45} r={r * .1} fill="#E7D7A8" opacity=".5" />
  </g>;
}

const DOTS: Array<[number, number, number]> = [
  [60, 130, 1.6], [130, 190, 1.2], [205, 110, 1.4], [268, 215, 1.1], [330, 60, 1.7], [392, 120, 1.2], [455, 30, 1.4], [520, 96, 1.1], [585, 48, 1.7],
  [662, 118, 1.3], [718, 38, 1.2], [772, 160, 1.6], [830, 84, 1.2], [905, 140, 1.5], [968, 62, 1.2], [1015, 186, 1.4], [1075, 118, 1.7], [1140, 170, 1.2],
  [160, 40, 1.2], [880, 20, 1.4], [1170, 60, 1.3], [40, 60, 1.1],
];
function SmallStars({ opacity = 1 }: { opacity?: number }) {
  return <g fill="#fff" opacity={opacity}>{DOTS.map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} />)}</g>;
}

/* ------------------------------------------------------------------ Meadow */

const meadow: Record<Phase, { sky: [string, string, string]; sun: string; cloud: [string, string]; far: string; far2: string; lake: [string, string]; mid: string; front: string; low: string; pine: [string, string]; stem: string }> = {
  manana: { sky: ["#9CCBE8", "#F7DDB8", "#FCEBC9"], sun: "#FFD566", cloud: ["#FFFFFF", "#F6DFC8"], far: "#A9CDB4", far2: "#84B795", lake: ["#CFE6E6", "#8FC2CF"], mid: "#63A56F", front: "#3F8A55", low: "#2D6E45", pine: ["#3E8059", "#235B40"], stem: "#1E5636" },
  mediodia: { sky: ["#5FB4E5", "#A9DBF0", "#DDF2EE"], sun: "#FFE17A", cloud: ["#FFFFFF", "#D9EAF3"], far: "#9CCDB0", far2: "#6FB58A", lake: ["#8FD3E6", "#4DA6C8"], mid: "#58A763", front: "#3A8F50", low: "#287143", pine: ["#357F55", "#1D5A3C"], stem: "#1B5634" },
  tarde: { sky: ["#6B4B8A", "#E27E6D", "#FBC27C"], sun: "#FFB45A", cloud: ["#F4B2A0", "#C9788A"], far: "#8C6A8C", far2: "#6A5C7E", lake: ["#F2AE86", "#A96C86"], mid: "#4F6E5C", front: "#355B49", low: "#24483A", pine: ["#2F5548", "#1B3A34"], stem: "#16372C" },
  noche: { sky: ["#0D1636", "#22326A", "#465A92"], sun: "#FFF4D2", cloud: ["#3A4B80", "#2B3967"], far: "#2F4470", far2: "#253A5E", lake: ["#4B669B", "#22386B"], mid: "#1D3F45", front: "#163337", low: "#0F272B", pine: ["#17363C", "#0D2429"], stem: "#3B7A5C" },
};
const petals = ["#F0567A", "#FFB52E", "#9C7BEA", "#FF7F50", "#F7F2FF", "#4FA3E8"];

function Flower({ slot, stem }: { slot: Slot; stem: string }) {
  const color = petals[slot.index % petals.length];
  const height = [54, 44, 60, 48][slot.index % 4];
  const lean = slot.index % 2 ? 4 : -4;
  if (!slot.open) return <g>
    <path d={`M0 0Q${lean} ${-height * .3} 0 ${-height * .5}`} stroke={stem} strokeWidth="3.5" fill="none" strokeLinecap="round" />
    <path d={`M0 -4c-9-2-13-8-14-15 9 1 14 6 14 15ZM0 -6c8-1 12-6 13-12-8 1-12 5-13 12Z`} fill={stem} />
    <path d={`M0 ${-height * .5 + 3}c-7-3-7-11 0-17 7 6 7 14 0 17Z`} fill="#8CC37B" />
  </g>;
  const kind = slot.index % 3;
  return <g>
    <path d={`M0 0Q${lean} ${-height * .5} 0 ${-height}`} stroke={stem} strokeWidth="3.5" fill="none" strokeLinecap="round" />
    <path d="M0 -8c-12-2-17-10-18-19 11 1 18 8 18 19ZM0 -14c10-1 15-8 16-16-10 1-15 7-16 16Z" fill={stem} />
    <g transform={`translate(0 ${-height})`}>
      {kind === 0 && <><path d="M0 6c-13 0-17-10-15-26 6 3 8 6 9 9 1-6 3-10 6-14 3 4 5 8 6 14 1-3 3-6 9-9 2 16-2 26-15 26Z" fill={color} /><path d="M0 6c-6-5-6-20 0-31 6 11 6 26 0 31Z" fill="#fff" opacity=".28" /></>}
      {kind === 1 && <><g fill={color}>{[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => <ellipse key={angle} rx="6" ry="12" cy="-12" transform={`rotate(${angle})`} />)}</g><circle r="7.5" fill="#7A4A1C" /><circle r="4" cx="-1.5" cy="-1.5" fill="#A66A2C" /></>}
      {kind === 2 && <><g fill={color}>{[0, 72, 144, 216, 288].map((angle) => <circle key={angle} r="9" cy="-10" transform={`rotate(${angle})`} />)}</g><circle r="6.5" fill="#FFE07A" /></>}
    </g>
  </g>;
}

function Meadow({ id, phase, slots }: DrawingProps) {
  const c = meadow[phase];
  const night = phase === "noche";
  const sun: Record<Phase, [number, number]> = { manana: [905, 196], mediodia: [860, 138], tarde: [770, 232], noche: [890, 150] };
  const [sx, sy] = sun[phase];
  const window = night || phase === "tarde" ? "#FFD36B" : "#5E7C8C";
  return <>
    <defs>
      <Gradient id={`${id}-sky`} stops={[["0", c.sky[0]], ["0.55", c.sky[1]], ["0.8", c.sky[2]]]} />
      <Gradient id={`${id}-lake`} stops={[["0", c.lake[0]], ["1", c.lake[1]]]} />
      <Gradient id={`${id}-glow`} radial stops={[["0", c.sun, .6], ["1", c.sun, 0]]} />
      <Gradient id={`${id}-front`} stops={[["0", c.front], ["1", c.low]]} />
      <Gradient id={`${id}-mid`} stops={[["0", c.mid], ["1", c.front]]} />
    </defs>
    <rect width="1200" height="420" fill={`url(#${id}-sky)`} />
    {night ? <><SmallStars opacity={.8} /><Moon x={sx} y={sy} id={id} /></> : <>
      <circle cx={sx} cy={sy} r="150" fill={`url(#${id}-glow)`} /><circle cx={sx} cy={sy} r="34" fill={c.sun} />
    </>}
    <Cloud x={1040} y={176} s={.72} color={c.cloud[0]} shade={c.cloud[1]} slow />
    <Cloud x={700} y={132} s={.6} color={c.cloud[0]} shade={c.cloud[1]} />
    <Cloud x={420} y={196} s={.42} color={c.cloud[0]} shade={c.cloud[1]} slow />
    <path d="M0 262C90 226 170 214 262 238 340 206 430 204 520 236 610 210 720 214 806 240 900 206 1010 206 1200 246V420H0Z" fill={c.far} />
    <path d="M0 284C130 244 250 250 360 276 470 262 560 264 640 276 780 250 960 244 1200 276V420H0Z" fill={c.far2} />
    <path d="M330 420C360 330 440 284 600 284s250 46 280 136Z" fill={`url(#${id}-lake)`} />
    <g stroke="#fff" strokeLinecap="round" strokeWidth="2.5" opacity={night ? .25 : .55}><path d="M470 310h40M560 300h62M650 316h48M520 326h70M612 334h34M700 330h36" /></g>
    <g className="scene-bob"><path d="M618 303h46c-3 9-9 13-23 13s-20-4-23-13Z" fill={night ? "#10202E" : "#8C3B2C"} /><path d="M640 299v-40c14 12 20 26 21 40Z" fill={night ? "#8FA3CC" : "#FFFDF4"} /><path d="M636 299v-31c-9 9-13 20-14 31Z" fill={night ? "#7288B8" : "#FBE3C4"} /></g>
    {[[62, 306, .8], [104, 318, 1.05], [150, 306, .72], [206, 322, .9], [252, 312, .64], [306, 322, .56]].map(([x, y, s]) => <Pine key={x} x={x} y={y} s={s} color={c.pine[0]} shade={c.pine[1]} />)}
    <path d="M0 318C140 286 300 300 420 352 470 374 520 392 560 420H0Z" fill={`url(#${id}-mid)`} />
    <path d="M1200 296C1060 282 900 300 800 346 750 370 700 398 660 420H1200Z" fill={`url(#${id}-mid)`} />
    {[[1010, 308, .8], [1052, 318, 1.1], [1102, 310, .8], [1150, 322, 1.2]].map(([x, y, s]) => <Pine key={x} x={x} y={y} s={s} color={c.pine[0]} shade={c.pine[1]} />)}
    <g transform="translate(882 272)">
      <path d="M52-18h9V-46h-9Z" fill={night ? "#2A2440" : "#9C5A45"} />
      <path d="M0 0h84v50H0Z" fill={night ? "#59628C" : "#FFF6E6"} /><path d="M54 0h30v50H54Z" fill={night ? "#3F486F" : "#E4D2BC"} />
      <path d="M-9 2 24-32h42L93 2Z" fill={night ? "#3A2B4B" : "#C8432F"} /><path d="M66-32 93 2H56Z" fill={night ? "#2A1F39" : "#9E3024"} />
      <path d="M11 13h14v15H11ZM33 13h14v15H33ZM63 13h12v15H63Z" fill={window} /><path d="M26 32h12v18H26Z" fill={night ? "#2A2440" : "#7C4B33"} />
    </g>
    <path d="M0 372C150 340 330 342 520 358S900 366 1200 338V420H0Z" fill={`url(#${id}-front)`} />
    <g stroke={c.mid} strokeWidth="2.5" strokeLinecap="round" fill="none" opacity=".8">
      {[40, 118, 196, 262, 338, 870, 942, 1010, 1090, 1160].map((x, index) => <path key={x} d={`M${x} ${392 + (index % 3) * 8}c-2-8-6-12-9-14M${x} ${392 + (index % 3) * 8}v-17M${x} ${392 + (index % 3) * 8}c2-7 5-11 9-13`} />)}
    </g>
    <g className="scene-slots">{slots.map((slot) => <Grow key={slot.index} slot={slot} y={slot.index % 2 ? 406 : 396} scale={.98}><Flower slot={slot} stem={c.stem} /></Grow>)}</g>
    {night && <g fill="#FFE58A">{[[330, 330], [452, 352], [760, 340], [840, 366], [560, 330], [1010, 352]].map(([x, y], index) => <circle key={x} cx={x} cy={y} r="3" className="scene-twinkle" style={{ animationDelay: `${index * -.9}s` }} />)}</g>}
  </>;
}

/* -------------------------------------------------------------------- Reef */

const reef: Record<Phase, { water: [string, string, string]; far: string; sand: [string, string]; ray: number }> = {
  manana: { water: ["#2E8FA8", "#1D6E94", "#134B78"], far: "#175A80", sand: ["#3C7F95", "#245A78"], ray: .24 },
  mediodia: { water: ["#1F92B8", "#136C9F", "#0D4A7E"], far: "#125688", sand: ["#3E86A4", "#215A80"], ray: .3 },
  tarde: { water: ["#7B4F86", "#3D3F80", "#1E2B63"], far: "#2F3673", sand: ["#5B4D86", "#33346A"], ray: .2 },
  noche: { water: ["#122D5C", "#0C1F48", "#081534"], far: "#0E2550", sand: ["#1F3B69", "#122750"], ray: .1 },
};

function Reef({ id, phase, slots }: DrawingProps) {
  const c = reef[phase];
  return <>
    <defs>
      <Gradient id={`${id}-water`} stops={[["0", c.water[0]], ["0.5", c.water[1]], ["1", c.water[2]]]} />
      <Gradient id={`${id}-sand`} stops={[["0", c.sand[0]], ["1", c.sand[1]]]} />
      <Gradient id={`${id}-ray`} stops={[["0", "#fff", c.ray], ["1", "#fff", 0]]} />
      <Gradient id={`${id}-pearl`} radial stops={[["0", "#FFFFFF"], ["0.55", "#FFF1F5"], ["1", "#E9C6DA"]]} />
      <Gradient id={`${id}-jelly`} stops={[["0", "#F7C9EE", .95], ["1", "#C58BE6", .55]]} />
    </defs>
    <rect width="1200" height="420" fill={`url(#${id}-water)`} />
    <g fill={`url(#${id}-ray)`}><path d="M420-10 250 350h110L500-10ZM560-10 500 380h120L650-10ZM720-10 800 360h100L790-10ZM900-10l190 340h90L980-10Z" /></g>
    <path d="M0 300C110 262 200 292 300 300S500 262 620 290 860 310 940 276 1110 280 1200 262V420H0Z" fill={c.far} />
    <g className="scene-swim" fill="#FFB04A">{[[330, 176], [368, 160], [386, 190], [424, 172], [352, 206]].map(([x, y]) => <path key={x} d={`M${x} ${y}c6-8 18-8 25 0-7 8-19 8-25 0Zm0 0-9-7v14Z`} />)}</g>
    <g className="scene-swim scene-back" fill="#FF7E8A">{[[930, 214], [970, 198], [1004, 222]].map(([x, y]) => <path key={x} d={`M${x} ${y}c-8-11-24-11-33 0 9 11 25 11 33 0Zm0 0 12-9v18Z`} />)}</g>
    <g className="scene-bob" transform="translate(806 180)">
      <g stroke="#E3B4F2" strokeWidth="3" fill="none" strokeLinecap="round" opacity=".8"><path d="M-20 4c-6 16 5 22 0 40M-7 5c-4 18 6 26 1 48M7 5c5 16-5 26 1 46M20 4c5 14-6 24-1 38" /></g>
      <path d="M-31 6C-33-22-16-36 0-36S33-22 31 6c-6 5-9-2-15 1-6 4-10-1-16 0-6-1-10 4-16 0-6-3-9 4-15-1Z" fill={`url(#${id}-jelly)`} /><ellipse cx="-9" cy="-20" rx="7" ry="10" fill="#fff" opacity=".35" transform="rotate(24 -9 -20)" />
    </g>
    <g strokeLinecap="round" fill="none">
      <g stroke="#E8586B" strokeWidth="13"><path d="M182 392V318M182 352c-24-3-30-20-31-41M182 338c22-2 28-20 29-38" /><path d="M151 316c-13-4-16-13-16-24M211 304c12-4 14-14 15-23M182 322v-32" strokeWidth="9" /></g>
      <g stroke="#F59B52" strokeWidth="12"><path d="M1032 392v-62M1032 356c22-2 29-18 30-36M1032 346c-20-3-26-16-27-31" /><path d="M1062 324c10-4 13-11 13-20M1005 318c-10-4-12-11-12-19" strokeWidth="8" /></g>
      <g stroke="#3FAE8D" strokeWidth="9" className="scene-sway"><path d="M92 402c-13-30 12-48-1-82-7-20 5-34 2-52M116 404c12-26-10-46 4-76M1118 402c-13-32 13-50 0-88-6-18 6-30 3-48M1144 404c12-26-9-42 5-68" /></g>
    </g>
    <path d="M248 392c-9-42 12-66 38-66s47 24 38 66Z" fill="#A66BD1" /><path d="M262 392c-5-32 4-50 24-50M286 392v-52M310 392c5-32-4-50-24-50" stroke="#C99AEA" strokeWidth="4" fill="none" />
    <path d="M888 392c-6-34 10-52 32-52s38 18 32 52Z" fill="#E77AA8" /><g fill="#F6B2CF">{[[906, 366], [922, 354], [936, 370], [918, 378]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="4.5" />)}</g>
    <path d="M0 378C140 352 270 366 420 376S700 362 860 376s230-16 340-10V420H0Z" fill={`url(#${id}-sand)`} />
    <g className="scene-slots">{slots.map((slot) => <Grow key={slot.index} slot={slot} y={slot.index % 2 ? 402 : 388} scale={.9}>
      {slot.open ? <>
        <path d="M-27-13C-31-42-14-54 0-54S31-42 27-13Z" fill="#F7A8B8" /><path d="M-15-14-20-42M-5-14-7-52M5-14 7-52M15-14 20-42" stroke="#D97B92" strokeWidth="2.5" /><path d="M-24-13C-26-33-13-43 0-43S26-33 24-13Z" fill="#7E2F4E" opacity=".55" />
        <circle cy="-20" r="21" fill="#fff" opacity=".16" /><circle cy="-19" r="11.5" fill={`url(#${id}-pearl)`} /><circle cx="-4" cy="-23" r="3" fill="#fff" />
        <path d="M-29-13c3 14 14 19 29 19s26-5 29-19c-7 6-12-1-19 3-5 3-7 0-10 0s-5 3-10 0c-7-4-12 3-19-3Z" fill="#FFC5CF" />
      </> : <><path d="M-25-3C-27-20-12-27 0-27S27-20 25-3Z" fill="#8FA9C4" /><path d="M-13-4-16-20M0-4v-22M13-4l3-16" stroke="#6B88A8" strokeWidth="2.5" /><path d="M-27-4c4 9 13 12 27 12s23-3 27-12c-14 6-40 6-54 0Z" fill="#A9BFD4" /></>}
    </Grow>)}</g>
    <g fill="none" stroke="#fff" strokeWidth="1.5" opacity=".45">{[[472, 250, 5], [484, 224, 3.5], [738, 272, 4], [748, 250, 6], [222, 240, 4]].map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} />)}</g>
  </>;
}

/* --------------------------------------------------------------- Night sky */

const night: Record<Phase, { sky: [string, string, string, string]; ridge: [string, string, string]; lake: [string, string] }> = {
  manana: { sky: ["#1B2150", "#4B4388", "#A86C9C", "#F0A48C"], ridge: ["#6C5A93", "#3D3B72", "#1D2148"], lake: ["#D88F98", "#4A4180"] },
  mediodia: { sky: ["#101B4A", "#24418A", "#3F74B4", "#86B6D2"], ridge: ["#4A78AC", "#28487F", "#132750"], lake: ["#7DB0D0", "#2C5590"] },
  tarde: { sky: ["#1A1845", "#4A2F78", "#A04A7E", "#EE8A64"], ridge: ["#6E3F7C", "#3C2A61", "#1C173F"], lake: ["#E08A74", "#4B2F6C"] },
  noche: { sky: ["#070B24", "#121C4C", "#28357A", "#55539C"], ridge: ["#333F7D", "#1C2654", "#0D1432"], lake: ["#4D5BA0", "#18224F"] },
};

function NightSky({ id, phase, slots }: DrawingProps) {
  const c = night[phase];
  return <>
    <defs>
      <Gradient id={`${id}-sky`} stops={[["0", c.sky[0]], ["0.35", c.sky[1]], ["0.62", c.sky[2]], ["0.78", c.sky[3]]]} />
      <Gradient id={`${id}-lake`} stops={[["0", c.lake[0]], ["1", c.lake[1]]]} />
      <Gradient id={`${id}-glow`} radial stops={[["0", "#FFF4D2", .4], ["1", "#FFF4D2", 0]]} />
      <Gradient id={`${id}-star`} radial stops={[["0", "#FFFFFF", .75], ["0.4", "#CFE0FF", .28], ["1", "#CFE0FF", 0]]} />
      <Gradient id={`${id}-aurora`} stops={[["0", "#5EF2C2", 0], ["0.6", "#5EF2C2", .34], ["1", "#8C7BFF", 0]]} />
      <Gradient id={`${id}-fire`} radial stops={[["0", "#FFB347", .75], ["1", "#FFB347", 0]]} />
    </defs>
    <rect width="1200" height="420" fill={`url(#${id}-sky)`} />
    {phase === "noche" && <path className="scene-aurora" d="M140 70C300 130 380 20 560 74s290 60 470-26v150C900 250 760 180 600 196S300 260 140 190Z" fill={`url(#${id}-aurora)`} />}
    <SmallStars />
    <Moon x={960} y={156} r={27} id={id} />
    <g className="scene-slots">{slots.map((slot) => {
      const y = 214 + [0, -34, 26, 12, -16, 30, -40, 4, 20, -28, 34, -8][slot.index];
      return <Grow key={slot.index} slot={slot} y={y}>
        {slot.open ? <><circle r="32" fill={`url(#${id}-star)`} /><path className="scene-twinkle" style={{ animationDelay: `${slot.index * -.7}s` }} d="M0-17C1.5-4 4-1.5 17 0 4 1.5 1.5 4 0 17-1.5 4-4 1.5-17 0-4-1.5-1.5-4 0-17Z" fill="#fff" /></>
          : <circle r="4" fill="none" stroke="#fff" strokeWidth="1.5" strokeDasharray="2.5 3" opacity=".75" />}
      </Grow>;
    })}</g>
    <path d="M0 312 90 262l70 34 96-74 84 62 70-34 110 54 96-48 104 52 118-88 92 66 86-44 184 80V420H0Z" fill={c.ridge[0]} />
    <path d="M256 222 340 284l-30-8-22 12-26-30-22 8ZM838 218l92 66-34-8-26 10-30-34-24 10Z" fill="#fff" opacity=".22" />
    <path d="M0 336 130 296l110 36 120-28 150 40 140-30 130 28 150-42 120 34 150-26V420H0Z" fill={c.ridge[1]} />
    <path d="M250 420C300 366 430 348 620 348s300 24 350 72Z" fill={`url(#${id}-lake)`} />
    <g stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".32"><path d="M520 366h64M620 376h90M480 384h52M700 392h64M566 398h70" /></g>
    <path d="M0 360C110 340 260 352 370 420H0ZM1200 350C1080 340 930 356 850 420h350Z" fill={c.ridge[2]} />
    {[[36, 372, 1], [84, 380, 1.3], [140, 372, .9], [196, 386, 1.05], [1010, 382, .9], [1062, 374, 1.25], [1120, 384, 1], [1168, 372, 1.3]].map(([x, y, s]) => <Pine key={x} x={x} y={y} s={s} color={c.ridge[2]} shade="#070B1E" />)}
    <circle cx="300" cy="392" r="66" fill={`url(#${id}-fire)`} />
    <path d="M262 404 298 352l40 52Z" fill="#F08A3C" /><path d="M298 352l40 52h-22Z" fill="#B85A24" /><path d="M298 366l14 38h-26Z" fill="#FFE08A" />
  </>;
}

/* -------------------------------------------------------------------- Pond */

const pond: Record<Phase, { water: [string, string]; deep: string; light: string; pad: [string, string]; leaf: string }> = {
  manana: { water: ["#4E9F9C", "#2C7A84"], deep: "#22616F", light: "#BFE9DD", pad: ["#6DB877", "#3F8F5C"], leaf: "#2C7350" },
  mediodia: { water: ["#3EA6A8", "#1F7F8E"], deep: "#186578", light: "#C9F5EC", pad: ["#6CC06F", "#3B9356"], leaf: "#24774B" },
  tarde: { water: ["#8A5F7A", "#4B4A78"], deep: "#373866", light: "#FFCFA8", pad: ["#6E9A70", "#41725F"], leaf: "#2D5550" },
  noche: { water: ["#1B4563", "#112C4D"], deep: "#0B203C", light: "#9FC6E8", pad: ["#35705E", "#214F4C"], leaf: "#173D3F" },
};

function Koi({ x, y, turn, colors, slow }: { x: number; y: number; turn: number; colors: [string, string]; slow?: boolean }) {
  return <g transform={`translate(${x} ${y}) rotate(${turn})`}><g className={slow ? "scene-koi scene-slow" : "scene-koi"}>
    <path d="M-46 0c-14-15-26-17-34-15 9 8 9 22 0 30 8 2 20 0 34-15Z" fill={colors[0]} opacity=".7" /><path d="M8-12C2-26-10-28-16-26c4 5 6 10 8 16ZM8 12C2 26-10 28-16 26c4-5 6-10 8-16Z" fill={colors[0]} opacity=".7" />
    <path d="M52 0C40-17 6-19-50-2v4C6 19 40 17 52 0Z" fill={colors[0]} /><path d="M34-9C22-14 10-14 4-12c2 8 2 14-4 20 14 4 26 2 34-2-6-4-6-10 0-15ZM-12-9c-8 0-14 2-20 4 6 2 6 6 2 9 8 2 14 2 20 1-6-5-6-9-2-14Z" fill={colors[1]} />
    <circle cx="42" cy="-5" r="2" fill="#1B1B22" /><circle cx="42" cy="5" r="2" fill="#1B1B22" />
  </g></g>;
}

function Pad({ r, colors, turn = 0 }: { r: number; colors: [string, string]; turn?: number }) {
  return <g transform={`rotate(${turn})`}>
    <path d={`M0 0 ${r * .94} ${-r * .34}A${r} ${r} 0 1 0 ${r * .94} ${r * .34}Z`} fill={colors[1]} transform="translate(2 5)" opacity=".5" />
    <path d={`M0 0 ${r * .94} ${-r * .34}A${r} ${r} 0 1 0 ${r * .94} ${r * .34}Z`} fill={colors[0]} />
    <g stroke={colors[1]} strokeWidth="1.8" opacity=".75">{[60, 105, 150, 195, 240, 290].map((angle) => <path key={angle} d={`M0 0 ${(r * .84 * Math.cos(angle * Math.PI / 180)).toFixed(2)} ${(r * .84 * Math.sin(angle * Math.PI / 180)).toFixed(2)}`} />)}</g>
  </g>;
}

function Pond({ id, phase, slots }: DrawingProps) {
  const c = pond[phase];
  const petal = "M0 2C-9-6-8-19 0-27 8-19 9-6 0 2Z";
  return <>
    <defs><Gradient id={`${id}-water`} stops={[["0", c.water[0]], ["1", c.water[1]]]} /></defs>
    <rect width="1200" height="420" fill={`url(#${id}-water)`} />
    <g fill={c.deep} opacity=".4"><path d="M40 210c80-60 190-40 210 20s-70 110-150 90S-20 260 40 210ZM470 150c60-50 180-50 210 0s-20 90-100 90-160-50-110-90ZM860 300c50-60 190-70 240-10s0 120-90 120-190-60-150-110Z" /></g>
    <g fill="none" stroke={c.light} strokeWidth="2.5" opacity=".28" strokeLinecap="round"><path d="M80 130c40-18 70 14 110-4s62 8 90-4M360 250c34-16 62 12 98-4s60 8 88-6M690 200c40-18 66 12 104-4s70 10 96-4M930 128c30-14 60 12 92-2s50 8 80-4M180 320c36-16 64 12 98-2M760 390c30-14 60 10 96-4M640 96c26-12 48 8 74-2" /></g>
    <Koi x={350} y={196} turn={14} colors={["#FFF6EC", "#F0562E"]} /><Koi x={842} y={236} turn={196} colors={["#FF9B3D", "#FFF2DC"]} slow /><Koi x={1010} y={176} turn={150} colors={["#FFFDF8", "#2B2B36"]} /><Koi x={600} y={222} turn={-12} colors={["#F4B63F", "#E8622E"]} slow />
    {[[86, 300, 40, 30], [196, 262, 27, 200], [1118, 292, 42, 130], [1046, 372, 30, 260], [962, 330, 24, 20], [270, 374, 34, 100]].map(([x, y, r, turn]) => <g key={x} transform={`translate(${x} ${y})`}><Pad r={r} colors={c.pad} turn={turn} /></g>)}
    <g className="scene-slots">{slots.map((slot) => <Grow key={slot.index} slot={slot} y={[330, 372, 384, 318, 326, 378, 380, 322, 330, 374, 376, 326][slot.index]} scale={.86}>
      <Pad r={33} colors={c.pad} turn={slot.index * 67} />
      {slot.open && <><g fill="#F28DB6">{[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => <path key={angle} d={petal} transform={`rotate(${angle})`} />)}</g>
        <g fill="#FFD3E4">{[22, 82, 142, 202, 262, 322].map((angle) => <path key={angle} d={petal} transform={`rotate(${angle}) scale(.72)`} />)}</g><circle r="6.5" fill="#FFD257" /></>}
    </Grow>)}</g>
    <g fill={c.leaf}><path d="M0 420V318c26 8 40 30 42 52 16-22 40-28 60-26-8 28-26 42-46 46 20-2 38 8 46 30ZM1200 420V300c-28 10-42 34-44 60-18-22-44-26-64-22 10 28 28 42 50 46-22 0-40 12-46 36Z" /></g>
    <g fill="#E0568C"><circle cx="38" cy="338" r="9" /><circle cx="52" cy="330" r="7" /><circle cx="1162" cy="326" r="9" /><circle cx="1150" cy="314" r="7" /></g>
  </>;
}

/* ------------------------------------------------------------ Snow village */

const village: Record<Phase, { sky: [string, string]; far: string; snow: [string, string]; front: [string, string]; pine: [string, string]; wall: string; window: string; wire: string }> = {
  manana: { sky: ["#A9CBE8", "#FBE0D2"], far: "#C4D3E6", snow: ["#F2F5FB", "#D3DFEF"], front: ["#FFFFFF", "#DCE6F3"], pine: ["#4F8577", "#2F5F5A"], wall: "#FFF4E2", window: "#7391A8", wire: "#51647D" },
  mediodia: { sky: ["#7FBCE6", "#D8EDF6"], far: "#B7D0E6", snow: ["#F7FAFE", "#D6E3F2"], front: ["#FFFFFF", "#DFE9F5"], pine: ["#44836F", "#275C52"], wall: "#FFF6E8", window: "#6C8EA8", wire: "#46607C" },
  tarde: { sky: ["#5C4A8C", "#F0977F"], far: "#8E6F9E", snow: ["#E9C6D2", "#B08FB6"], front: ["#F3DBE2", "#BFA0C4"], pine: ["#3F5670", "#283A56"], wall: "#8A5E74", window: "#FFD772", wire: "#2E2A50" },
  noche: { sky: ["#0C1838", "#2C4478"], far: "#2A3F6E", snow: ["#8FA9D4", "#506C9E"], front: ["#B9CBE8", "#6C87B6"], pine: ["#24465A", "#142E42"], wall: "#3E4468", window: "#FFD772", wire: "#0B142C" },
};
const bulbs = ["#FF5A5F", "#FFC53D", "#4CC38A", "#4DA3FF", "#C77DFF", "#FF8A3D"];

function House({ x, y, w, h, roof, wall, window }: { x: number; y: number; w: number; h: number; roof: string; wall: string; window: string }) {
  return <g transform={`translate(${x} ${y})`}>
    <path d={`M${w * .68}-22h11v22h-11Z`} fill="#7A4A48" /><path d={`M${w * .68 - 2}-26h15v7h-15Z`} fill="#fff" />
    <path d={`M0 0h${w}v${h}H0Z`} fill={wall} /><path d={`M${w * .64} 0h${w * .36}v${h}h-${w * .36}Z`} fill="#000" opacity=".12" />
    <path d={`M-9 3 ${w / 2}-34 ${w + 9} 3Z`} fill={roof} /><path d={`M-12 5C2-8 ${w / 2 - 12}-34 ${w / 2}-41 ${w / 2 + 12}-34 ${w - 2}-8 ${w + 12} 5c-8 5-14-2-20 0s-10 3-15-2-${w * .3}-22-${w * .27}-26C${w * .42}-16 24 2 17 5S0 6-12 5Z`} fill="#fff" />
    <path d={`M${w * .16} 12h15v17h-15ZM${w * .56} 12h15v17h-15Z`} fill={window} /><path d={`M${w * .16 + 7.5} 12v17M${w * .56 + 7.5} 12v17M${w * .16} 20.5h15M${w * .56} 20.5h15`} stroke={wall} strokeWidth="1.8" />
  </g>;
}

function Village({ id, phase, slots }: DrawingProps) {
  const c = village[phase];
  const dark = phase === "noche" || phase === "tarde";
  const wireY = (x: number) => 226 + 26 * (1 - ((x - CENTER) / 330) ** 2);
  return <>
    <defs>
      <Gradient id={`${id}-sky`} stops={[["0", c.sky[0]], ["0.75", c.sky[1]]]} />
      <Gradient id={`${id}-snow`} stops={[["0", c.snow[0]], ["1", c.snow[1]]]} />
      <Gradient id={`${id}-front`} stops={[["0", c.front[0]], ["1", c.front[1]]]} />
      <Gradient id={`${id}-glow`} radial stops={[["0", "#FFF4D2", .5], ["1", "#FFF4D2", 0]]} />
    </defs>
    <rect width="1200" height="420" fill={`url(#${id}-sky)`} />
    {phase === "noche" && <SmallStars opacity={.75} />}
    {dark ? <Moon x={948} y={150} r={25} id={id} /> : <><circle cx="948" cy="150" r="96" fill={`url(#${id}-glow)`} /><circle cx="948" cy="150" r="27" fill="#FFE9A8" /></>}
    <path d="M0 300 150 236l90 40 130-62 120 66 120-38 140 44 130-70 120 52 200-46V420H0Z" fill={c.far} />
    <path d="M0 330C160 286 320 296 470 316S780 290 930 306s200-10 270-20V420H0Z" fill={`url(#${id}-snow)`} />
    {[[70, 338, .95], [250, 330, .7], [430, 326, .62], [776, 324, .66], [986, 330, .85]].map(([x, y, s]) => <Pine key={x} x={x} y={y} s={s} color={c.pine[0]} shade={c.pine[1]} />)}
    <House x={128} y={306} w={84} h={46} roof="#B5443C" wall={c.wall} window={c.window} /><House x={312} y={312} w={74} h={42} roof="#3F6E8C" wall={c.wall} window={c.window} />
    <House x={474} y={306} w={80} h={46} roof="#C2703A" wall={c.wall} window={c.window} /><House x={648} y={308} w={78} h={44} roof="#4B7A5A" wall={c.wall} window={c.window} />
    <House x={842} y={302} w={90} h={50} roof="#8A4C7C" wall={c.wall} window={c.window} />
    <path d="M0 372C180 336 360 346 560 358S900 342 1200 352V420H0Z" fill={`url(#${id}-front)`} />
    <g transform="translate(1086 372)"><Pine x={0} y={0} s={2} color={c.pine[0]} shade={c.pine[1]} />
      <path d="M0-176l5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1Z" fill="#FFD24A" />
      <g>{[[-14, -110], [12, -96], [-28, -62], [6, -58], [30, -50], [-44, -18], [-12, -20], [24, -14], [48, -10]].map(([x, y], index) => <circle key={x} cx={x} cy={y} r="5" fill={bulbs[index % bulbs.length]} />)}</g></g>
    {[[30, 398, 1.3], [1168, 402, 1.2]].map(([x, y, s]) => <Pine key={x} x={x} y={y} s={s} color={c.pine[0]} shade={c.pine[1]} />)}
    <g className="scene-slots">
      <path d={`M270 ${wireY(270)}Q600 ${wireY(600) * 2 - wireY(270)} 930 ${wireY(930)}`} fill="none" stroke={c.wire} strokeWidth="2.5" />
      {slots.map((slot) => {
      const color = bulbs[slot.index % bulbs.length];
      return <Grow key={slot.index} slot={slot} y={wireY(slot.x)}>
        {slot.open && <circle cy="19" r="26" fill={color} opacity=".28" />}
        <path d="M-5 0H5V8H-5Z" fill={c.wire} /><path d="M0 34C-12 27-12 14-5 7H5c7 7 7 20-5 27Z" fill={slot.open ? color : "#fff"} opacity={slot.open ? 1 : .42} />
        {slot.open && <ellipse cx="-3" cy="16" rx="2" ry="5" fill="#fff" opacity=".7" />}
      </Grow>;
    })}</g>
    <g fill="#fff">{[[90, 60], [180, 240], [300, 130], [390, 270], [500, 180], [580, 290], [690, 150], [760, 250], [860, 220], [930, 280], [1040, 190], [1130, 250], [640, 90], [440, 80]].map(([x, y], index) => <circle key={x} cx={x} cy={y} r={2 + (index % 3) * .8} className="scene-snow" style={{ animationDelay: `${index * -1.1}s` }} />)}</g>
  </>;
}

const drawings: Record<SceneName, (props: DrawingProps) => ReactNode> = {
  pradera: Meadow, arrecife: Reef, cielo: NightSky, estanque: Pond, pueblo: Village,
};
