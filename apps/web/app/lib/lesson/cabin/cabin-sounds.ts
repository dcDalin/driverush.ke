/**
 * The cabin's sounds: the indicator relay's tick and tock, a switch's
 * click, the handbrake's ratchet and release, a gear going in (or
 * crunching without the clutch), an automatic's selector, the clutch, the
 * horn, the seat belt. Real recordings made inside cars (CC0;
 * `npm run build:cabin-sounds`, `docs/asset-rights.md`), fetched and
 * decoded once (`warmCabinSounds`); until one is in, a stand-in made here
 * in Web Audio plays instead, so a tap is never silent.
 */
import { CABIN_SOUND_FILES } from "./cabin-sounds.gen";

let ctx: AudioContext | null = null;
function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  if (ctx.state === "suspended") void ctx.resume().catch(() => {});
  return ctx;
}

/** A short burst of filtered noise: the body of a click or a clunk. */
function burst(
  c: AudioContext,
  at: number,
  {
    length,
    volume,
    freq,
    q = 1,
    type = "bandpass",
  }: {
    length: number;
    volume: number;
    freq: number;
    q?: number;
    type?: BiquadFilterType;
  },
) {
  const frames = Math.max(1, Math.round(c.sampleRate * length));
  const buffer = c.createBuffer(1, frames, c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i++) {
    const decay = Math.exp(-i / (frames / 5));
    data[i] = (Math.random() * 2 - 1) * decay;
  }
  const source = c.createBufferSource();
  source.buffer = buffer;
  const filter = c.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  filter.Q.value = q;
  const gain = c.createGain();
  gain.gain.value = volume;
  source.connect(filter).connect(gain).connect(c.destination);
  source.start(at);
}

export type CabinSound = keyof typeof CABIN_SOUND_FILES;

const recorded = new Map<CabinSound, AudioBuffer>();
let warming: Promise<void> | null = null;

/** Fetches and decodes every recorded sound, once. */
export function warmCabinSounds(): Promise<void> {
  const c = audio();
  if (!c) return Promise.resolve();
  warming ??= Promise.all(
    (Object.entries(CABIN_SOUND_FILES) as [CabinSound, string][]).map(
      async ([name, url]) => {
        try {
          const bytes = await (await fetch(url)).arrayBuffer();
          recorded.set(name, await c.decodeAudioData(bytes));
        } catch {
          // The stand-in plays instead.
        }
      },
    ),
  ).then(() => undefined);
  return warming;
}

/** Plays one of the cabin's sounds now. */
export function playCabin(sound: CabinSound, volume = 0.8): void {
  const c = audio();
  if (!c) return;
  void warmCabinSounds();
  const buffer = recorded.get(sound);
  if (buffer) {
    const source = c.createBufferSource();
    source.buffer = buffer;
    const gain = c.createGain();
    gain.gain.value = volume;
    source.connect(gain).connect(c.destination);
    source.start();
    return;
  }
  standIn(c, sound);
}

/** A sound made here, while its recording is not in yet. */
function standIn(c: AudioContext, sound: CabinSound): void {
  const t = c.currentTime + 0.005;
  switch (sound) {
    case "select":
    case "clutch":
    case "beltIn":
    case "beltOut":
      burst(c, t, { length: 0.04, volume: 0.3, freq: 600, q: 1 });
      return;
    // The relay: a bright tick as it closes, a duller tock as it opens.
    case "tick":
      burst(c, t, { length: 0.012, volume: 0.5, freq: 3200, q: 3 });
      burst(c, t, { length: 0.02, volume: 0.25, freq: 900, q: 2 });
      return;
    case "tock":
      burst(c, t, { length: 0.016, volume: 0.35, freq: 1500, q: 3 });
      return;
    case "click":
      burst(c, t, { length: 0.01, volume: 0.35, freq: 2400, q: 2 });
      return;
    // A ratchet: quick teeth, slowing as the lever comes up.
    case "ratchet":
      for (let i = 0; i < 7; i++) {
        burst(c, t + i * (0.03 + i * 0.006), {
          length: 0.008,
          volume: 0.3,
          freq: 2800,
          q: 4,
        });
      }
      return;
    case "release":
      burst(c, t, { length: 0.012, volume: 0.3, freq: 2200, q: 3 });
      burst(c, t + 0.12, { length: 0.05, volume: 0.35, freq: 400, q: 1 });
      return;
    case "clunk":
      burst(c, t, {
        length: 0.06,
        volume: 0.45,
        freq: 260,
        q: 1.2,
        type: "lowpass",
      });
      burst(c, t + 0.01, { length: 0.015, volume: 0.2, freq: 1800, q: 2 });
      return;
    // Gears grinding: a harsh rasp that will not go in.
    case "grind": {
      const osc = c.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(70, t);
      osc.frequency.linearRampToValueAtTime(55, t + 0.35);
      const shake = c.createOscillator();
      shake.frequency.value = 38;
      const depth = c.createGain();
      depth.gain.value = 0.25;
      const gain = c.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.18, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
      shake.connect(depth).connect(gain.gain);
      osc.connect(gain).connect(c.destination);
      osc.start(t);
      shake.start(t);
      osc.stop(t + 0.4);
      shake.stop(t + 0.4);
      for (let i = 0; i < 6; i++)
        burst(c, t + i * 0.05, {
          length: 0.04,
          volume: 0.15,
          freq: 1200,
          q: 0.7,
        });
      return;
    }
    // A small car's horn: two notes a third apart, a little buzzy.
    case "horn": {
      const gain = c.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
      gain.gain.setValueAtTime(0.12, t + 0.32);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      const tone = c.createBiquadFilter();
      tone.type = "lowpass";
      tone.frequency.value = 2400;
      tone.connect(gain).connect(c.destination);
      for (const f of [415, 520]) {
        const o = c.createOscillator();
        o.type = "square";
        o.frequency.value = f;
        o.connect(tone);
        o.start(t);
        o.stop(t + 0.42);
      }
      return;
    }
  }
}
