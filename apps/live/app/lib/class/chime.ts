/**
 * A short, soft two-note chime for things the host must not miss (a hand
 * up, someone asking to drive), made in the browser: no sound file to
 * load. Quiet, and at most one every 1.5 seconds however much happens.
 */
let context: AudioContext | null = null;
let last = 0;

export function chime() {
  if (typeof window === "undefined" || !("AudioContext" in window)) return;
  const now = performance.now();
  if (now - last < 1500) return;
  last = now;
  try {
    context ??= new AudioContext();
    const at = context.currentTime;
    for (const [i, hz] of [660, 880].entries()) {
      const tone = context.createOscillator();
      const level = context.createGain();
      tone.type = "sine";
      tone.frequency.value = hz;
      const start = at + i * 0.12;
      level.gain.setValueAtTime(0, start);
      level.gain.linearRampToValueAtTime(0.06, start + 0.02);
      level.gain.exponentialRampToValueAtTime(0.0001, start + 0.35);
      tone.connect(level).connect(context.destination);
      tone.start(start);
      tone.stop(start + 0.4);
    }
  } catch {
    // No sound is never a reason to fail.
  }
}
