import { useSyncExternalStore } from "react";

export const AMBIENTS = ["none", "rain", "waves", "deep"] as const;
export type Ambient = (typeof AMBIENTS)[number];
export const AMBIENT_LABELS: Record<Ambient, string> = { none: "Silencio", rain: "Lluvia", waves: "Olas", deep: "Grave" };

const LOOP_SECONDS = 8;
const JOIN_SECONDS = 0.5;
const FADE_SECONDS = 0.8;

const listeners = new Set<() => void>();
let ambient: Ambient = "none";
let playing: { context: AudioContext; master: GainNode } | null = null;

/** Noise made on the device: nothing to download, and it loops without a seam. */
function noise(context: AudioContext, brown: boolean) {
  const length = LOOP_SECONDS * context.sampleRate;
  const join = Math.floor(JOIN_SECONDS * context.sampleRate);
  const samples = new Float32Array(length + join);
  let last = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    samples[index] = brown ? last * 3.5 : white;
  }
  // The end fades into what came before the beginning.
  for (let index = 0; index < join; index += 1) {
    const mix = index / join;
    samples[index] = samples[index] * Math.sqrt(mix) + samples[length + index] * Math.sqrt(1 - mix);
  }
  const buffer = context.createBuffer(1, length, context.sampleRate);
  buffer.copyToChannel(samples.subarray(0, length), 0);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.start();
  return source;
}

function filter(context: AudioContext, type: BiquadFilterType, frequency: number) {
  const node = context.createBiquadFilter();
  node.type = type;
  node.frequency.value = frequency;
  return node;
}

function build(context: AudioContext, kind: Exclude<Ambient, "none">, output: AudioNode) {
  if (kind === "rain") {
    noise(context, false).connect(filter(context, "highpass", 700)).connect(filter(context, "lowpass", 5200)).connect(output);
    return 0.05;
  }
  if (kind === "deep") {
    noise(context, true).connect(filter(context, "lowpass", 420)).connect(output);
    return 0.3;
  }
  // The swell is a slow wave over the volume, one every nine seconds.
  const swell = context.createGain();
  swell.gain.value = 0.55;
  const depth = context.createGain();
  depth.gain.value = 0.42;
  const tide = context.createOscillator();
  tide.frequency.value = 1 / 9;
  tide.connect(depth).connect(swell.gain);
  tide.start();
  noise(context, true).connect(filter(context, "lowpass", 900)).connect(swell).connect(output);
  return 0.3;
}

function fadeOut() {
  if (!playing) return;
  const { context, master } = playing;
  playing = null;
  master.gain.setTargetAtTime(0, context.currentTime, FADE_SECONDS / 4);
  setTimeout(() => void context.close(), FADE_SECONDS * 1000);
}

/** Only from a gesture: browsers keep a page silent until someone touches it. */
export function playAmbient(next: Ambient) {
  fadeOut();
  ambient = next;
  if (next !== "none") {
    try {
      const context = new AudioContext();
      const master = context.createGain();
      master.gain.value = 0;
      master.connect(context.destination);
      const volume = build(context, next, master);
      master.gain.setTargetAtTime(volume, context.currentTime, FADE_SECONDS / 3);
      playing = { context, master };
    } catch { ambient = "none"; }
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const useAmbient = () => useSyncExternalStore(subscribe, () => ambient, () => "none" as Ambient);
