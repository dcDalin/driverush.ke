/**
 * The board's small sounds, as a strategy game answers each order: a tick
 * when something is picked, a soft thud when it is put down, two rising
 * notes for an order, a low buzz when there is no room. Made in the
 * browser (no files), very quiet, and only for the person who did it.
 */
export type Sfx = "pick" | "place" | "order" | "refuse";

let context: AudioContext | null = null;
let last = 0;

type Note = {
  hz: number;
  at: number;
  long: number;
  type: OscillatorType;
  to?: number;
};

const SOUNDS: Record<Sfx, Note[]> = {
  pick: [{ hz: 1320, at: 0, long: 0.05, type: "triangle" }],
  place: [{ hz: 180, at: 0, long: 0.12, type: "sine", to: 90 }],
  order: [
    { hz: 740, at: 0, long: 0.07, type: "triangle" },
    { hz: 990, at: 0.06, long: 0.09, type: "triangle" },
  ],
  refuse: [{ hz: 140, at: 0, long: 0.18, type: "square" }],
};

/** Off, for this browser: the class's sound switch, and reduced sound. */
let muted = false;
export function muteSfx(off: boolean) {
  muted = off;
}

export function sfx(kind: Sfx) {
  if (muted || typeof window === "undefined" || !("AudioContext" in window)) {
    return;
  }
  const now = performance.now();
  // A box of twenty pieces picked is one tick, not twenty.
  if (now - last < 40) return;
  last = now;
  try {
    context ??= new AudioContext();
    const start = context.currentTime;
    for (const note of SOUNDS[kind]) {
      const tone = context.createOscillator();
      const level = context.createGain();
      tone.type = note.type;
      const t = start + note.at;
      tone.frequency.setValueAtTime(note.hz, t);
      if (note.to)
        tone.frequency.exponentialRampToValueAtTime(note.to, t + note.long);
      level.gain.setValueAtTime(0, t);
      level.gain.linearRampToValueAtTime(
        note.type === "square" ? 0.015 : 0.04,
        t + 0.005,
      );
      level.gain.exponentialRampToValueAtTime(0.0001, t + note.long);
      tone.connect(level).connect(context.destination);
      tone.start(t);
      tone.stop(t + note.long + 0.02);
    }
  } catch {
    // No sound is never a reason to fail.
  }
}
