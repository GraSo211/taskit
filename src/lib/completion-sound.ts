type Note = { from: number; to: number; at: number; length: number; volume: number };

/** Sound is enhancement only: nothing may fail because audio is unavailable. */
function play(notes: Note[]) {
  if (typeof window === "undefined") return;

  const AudioContextClass = window.AudioContext
    || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) return;

  try {
    const context = new AudioContextClass();
    notes.forEach(({ from, to, at, length, volume }, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const start = context.currentTime + at;
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(from, start);
      oscillator.frequency.exponentialRampToValueAtTime(to, start + length / 2);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + length + 0.01);
      if (index === notes.length - 1) oscillator.addEventListener("ended", () => void context.close(), { once: true });
    });
  } catch { /* The gesture that asked for it still counts. */ }
}

/** A tiny, local confirmation tone. It is only called from a user gesture. */
export function playCompletionSound() {
  play([{ from: 620, to: 840, at: 0, length: 0.15, volume: 0.045 }]);
}

/** Three calm chimes when the focus timer reaches zero. */
export function playFocusBell() {
  play([660, 660, 880].map((tone, index) => ({ from: tone, to: tone, at: index * 0.55, length: 1.1, volume: 0.14 })));
}
