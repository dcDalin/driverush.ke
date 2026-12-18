/**
 * Audio for the trainers and lessons, client-only, two flavours:
 *
 *   • one-shot **SFX** (whoosh / reveal / correct / wrong / complete ...),
 *     files in `public/assets/sounds/`, kept for the whole visit (they are
 *     few and short);
 *   • **voice** clips: a sign's name (`audioSrc`, under
 *     `public/assets/road-signs/sounds/`), the theory drill's questions,
 *     answers and asides (`public/assets/theory-drill/sounds/`).
 *
 * Played with Howler.js (owner, 2026-12-13: "use the npm package for
 * optimized sounds") through its one Web Audio context, never an `<audio>`
 * element per clip: mobile browsers (iOS Safari above all) only let an
 * element play from a timer if that same element was played inside a tap
 * first, and the trainers speak on timers. Howler unlocks the context at the
 * first tap; we also resume it on every tap, as iOS suspends it again after
 * a call or the lock screen.
 *
 * Memory (owner, 2026-12-13: "doesn't keep consuming more and more memory
 * till it crashes"): a decoded clip is raw sound, about 190 KB a second, and
 * the drill alone is 18 minutes of speech (some 200 MB decoded). Voices are
 * therefore kept in a small cache with a budget ({@link VOICE_BUDGET_BYTES}):
 * once over it, the clips used longest ago are unloaded (Howler frees the
 * decoded sound), never the one playing. A clip that is needed again is
 * fetched from the browser's cache (or the service worker's) and decoded
 * again, which takes a moment, not the network.
 *
 * All exports no-op on the server.
 */
import { Howl, Howler } from "howler";

const browser = typeof window !== "undefined";

let gestureInstalled = false;

/** The audio context Howler plays through, once it exists. */
function context(): AudioContext | null {
  return browser ? (Howler.ctx ?? null) : null;
}

function resume() {
  const c = context();
  if (c && c.state !== "running") void c.resume().catch(() => {});
}

/**
 * Set up once, in the browser: no suspending the context after a quiet
 * spell (a drill's timer or a trainer's reveal would then start a sound in
 * a suspended context, outside a tap, and iOS keeps it silent), iOS's
 * playback session (else the silent switch mutes everything), and a resume
 * on every tap (capture phase, so it runs before a handler that starts a run
 * and schedules sound on a timer).
 */
function setUp() {
  if (gestureInstalled || !browser) return;
  gestureInstalled = true;
  Howler.autoSuspend = false;
  try {
    const session = (
      navigator as unknown as { audioSession?: { type: string } }
    ).audioSession;
    if (session) session.type = "playback";
  } catch {
    /* ignore */
  }
  for (const type of ["pointerdown", "touchend", "keydown", "click"]) {
    window.addEventListener(type, resume, { capture: true, passive: true });
  }
}

/** A Howl for one file, and a promise of whether it loaded. */
function howlOf(src: string): { howl: Howl; ready: Promise<boolean> } {
  setUp();
  let resolveReady: (ok: boolean) => void = () => {};
  const ready = new Promise<boolean>((resolve) => {
    resolveReady = resolve;
  });
  const howl = new Howl({
    src: [src],
    // Every file is an MP3; the address may carry `?v=`, so Howler is told.
    format: ["mp3"],
    preload: true,
    onload: () => resolveReady(true),
    onloaderror: () => resolveReady(false),
  });
  return { howl, ready };
}

// ---- one-shot SFX -----------------------------------------------------------
const SOUNDS = {
  reveal: "/assets/sounds/reveal.mp3", // answer drops, a card turns
  correct: "/assets/sounds/correct.mp3", // "knew it"
  wrong: "/assets/sounds/wrong.mp3", // "missed it"
  whoosh: "/assets/sounds/whoosh.mp3", // camera flies to a sign, a block arrives
  complete: "/assets/sounds/complete.mp3", // every sign mastered, a chapter done
  // The lesson player's own (Gonasi's sounds, as its player uses them).
  tap: "/assets/sounds/tap.mp3", // an answer picked
  next: "/assets/sounds/next.mp3", // Continue
  retry: "/assets/sounds/retry.mp3", // Try again
  show: "/assets/sounds/show.mp3", // Show me
  lesson: "/assets/sounds/lesson-complete.mp3", // a lesson finished
} as const;
export type SfxName = keyof typeof SOUNDS;

const SFX_VOLUME = 0.45;
/** The small sounds sit under the others, as in Gonasi's player. */
const QUIET: Partial<Record<SfxName, number>> = {
  tap: 0.16,
  retry: 0.16,
  show: 0.16,
  next: 0.4,
};
/** How loud an SFX plays while a voice is talking. */
const VOICE_DUCK = 0.4;

const sfx = new Map<SfxName, { howl: Howl; ready: Promise<boolean> }>();
// Bumped by stopAllSfx, so a sound still loading when you pause stays quiet.
let sfxGen = 0;

function sfxOf(name: SfxName) {
  let entry = sfx.get(name);
  if (!entry) {
    entry = howlOf(SOUNDS[name]);
    const made = entry;
    // A failed one is made again next time.
    void made.ready.then((ok) => {
      if (!ok && sfx.get(name) === made) {
        made.howl.unload();
        sfx.delete(name);
      }
    });
    sfx.set(name, entry);
  }
  return entry;
}

/** Play a one-shot SFX (restarts it if already playing). */
export function playSfx(name: SfxName, volume?: number): void {
  if (!browser) return;
  const gen = sfxGen;
  const { howl, ready } = sfxOf(name);
  void ready.then((ok) => {
    if (!ok || gen !== sfxGen) return;
    resume();
    howl.stop();
    // Under a voice, a tap or a chime steps back, so the word is never lost
    // under the click that answered it.
    const level = volume ?? QUIET[name] ?? SFX_VOLUME;
    const id = howl.play();
    howl.volume(voiceSrc ? level * VOICE_DUCK : level, id);
  });
}

/** Stop every SFX (call on pause / exit). */
export function stopAllSfx(): void {
  sfxGen++;
  for (const { howl } of sfx.values()) howl.stop();
}

// ---- voice clips --------------------------------------------------------------
/**
 * How much decoded voice is kept (bytes): about two minutes of speech, more
 * than any trainer warms ahead, little enough for a cheap phone.
 */
export const VOICE_BUDGET_BYTES = 24 * 1024 * 1024;

type Voice = {
  howl: Howl;
  ready: Promise<boolean>;
  /** Decoded size once loaded (0 before): seconds × rate × 4 bytes, mono. */
  bytes: number;
};
/** The voice cache, least recently used first (a Map keeps its order). */
const voices = new Map<string, Voice>();
let voiceBytes = 0;

/** The clip playing (or about to), so it is never unloaded under itself. */
let current: { src: string; howl: Howl; id: number | null } | null = null;
// Bumped on every play/stop, so only the latest request ever sounds.
let voiceGen = 0;
// The clip asked for and not yet finished (loading or playing), so a sign
// on screen can show it is the one talking.
let voiceSrc: string | null = null;
const voiceListeners = new Set<() => void>();

function setVoiceSrc(src: string | null) {
  if (voiceSrc === src) return;
  voiceSrc = src;
  for (const listener of voiceListeners) listener();
}

function dropVoice(src: string) {
  const entry = voices.get(src);
  if (!entry) return;
  voices.delete(src);
  voiceBytes -= entry.bytes;
  entry.howl.unload();
}

/** Unload the clips used longest ago until the cache fits its budget. */
function trimVoices() {
  for (const [src, entry] of voices) {
    if (voiceBytes <= VOICE_BUDGET_BYTES) return;
    // Still loading (nothing decoded yet) or playing: kept.
    if (entry.bytes === 0 || current?.src === src) continue;
    dropVoice(src);
  }
}

/** The cache's entry for a clip, made if new, and marked as just used. */
function voiceOf(src: string): Voice {
  const had = voices.get(src);
  if (had) {
    voices.delete(src);
    voices.set(src, had);
    return had;
  }
  const { howl, ready } = howlOf(src);
  const entry: Voice = { howl, ready, bytes: 0 };
  voices.set(src, entry);
  void ready.then((ok) => {
    if (voices.get(src) !== entry) return;
    if (!ok) {
      // Not kept: the next ask fetches it again.
      dropVoice(src);
      return;
    }
    const rate = context()?.sampleRate ?? 48_000;
    entry.bytes = Math.ceil(howl.duration() * rate * 4);
    voiceBytes += entry.bytes;
    trimVoices();
  });
  return entry;
}

/** Be told when a clip starts or stops (`useSyncExternalStore`). */
export function subscribeVoice(listener: () => void): () => void {
  voiceListeners.add(listener);
  return () => voiceListeners.delete(listener);
}

/** The clip asked for and still sounding (or loading), if any. */
export function voiceNow(): string | null {
  return voiceSrc;
}

/** How a voice clip goes: tried twice (a phone's network blinks), then let go. */
const VOICE_RETRY_MS = 400;

/**
 * Play a voice clip, stopping whichever clip is already playing.
 * `onEnd` runs when this clip has finished by itself (or could not play
 * after a second try), never when another clip or a stop cut it short: a
 * caller waiting to go on after a line is never told to go while a newer
 * one is talking.
 */
export function playVoice(
  src: string | null | undefined,
  onEnd?: () => void,
): void {
  stopVoice();
  if (!src || !browser) {
    onEnd?.();
    return;
  }
  const gen = voiceGen;
  setVoiceSrc(src);
  const giveUp = () => {
    if (gen !== voiceGen) return;
    current = null;
    setVoiceSrc(null);
    onEnd?.();
  };
  const attempt = (triesLeft: number) => {
    const entry = voiceOf(src);
    current = { src, howl: entry.howl, id: null };
    void entry.ready.then((ok) => {
      if (gen !== voiceGen) return;
      if (!ok) {
        if (triesLeft > 0) {
          window.setTimeout(() => {
            if (gen === voiceGen) attempt(triesLeft - 1);
          }, VOICE_RETRY_MS);
        } else giveUp();
        return;
      }
      resume();
      const id = entry.howl.play();
      current = { src, howl: entry.howl, id };
      entry.howl.once("end", giveUp, id);
      entry.howl.once("playerror", giveUp, id);
    });
  };
  attempt(1);
}

/** Fetch and decode a clip, resolved once it can play at once (or failed). */
export function loadVoice(src: string | null | undefined): Promise<boolean> {
  if (!src || !browser) return Promise.resolve(false);
  return voiceOf(src).ready;
}

/** Stop the voice clip currently playing, if any. */
export function stopVoice(): void {
  voiceGen++;
  if (current?.id != null) current.howl.stop(current.id);
  current = null;
  setVoiceSrc(null);
  // The one that was playing may have kept the cache over its budget.
  trimVoices();
}

/**
 * Let go of every voice clip but the one playing: on leaving a trainer, so
 * its clips are not held while something else runs.
 */
export function releaseVoices(): void {
  for (const src of [...voices.keys()]) {
    if (current?.src !== src) dropVoice(src);
  }
}

// ---- warming ---------------------------------------------------------------
/** The sounds the sign and board trainers play. */
const TRAINER_SFX: readonly SfxName[] = [
  "reveal",
  "correct",
  "wrong",
  "whoosh",
  "complete",
];

/**
 * Start fetching and decoding sounds, so the first one isn't late: a
 * trainer's by default, or the ones named.
 */
export function warmSfx(names: readonly SfxName[] = TRAINER_SFX): void {
  if (!browser) return;
  for (const name of names) sfxOf(name);
}

/** Start fetching and decoding a voice clip ahead of when it plays. */
export function warmVoice(src: string | null | undefined): void {
  if (src && browser) voiceOf(src);
}

// ---- haptics ------------------------------------------------------------------
/**
 * iPhones have no vibration API. Since iOS 18 a switch control gives the
 * phone's own tick when it is toggled, a label's click included, so one
 * hidden switch is kept for that. It only ticks inside a tap, which is when
 * we call it; anywhere it does nothing, nothing happens.
 */
let tickLabel: HTMLLabelElement | null | undefined;

function iosTick(): void {
  if (tickLabel === undefined) {
    tickLabel = null;
    const ios =
      /iP(hone|ad|od)/.test(navigator.userAgent) ||
      (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent));
    if (ios) {
      const label = document.createElement("label");
      label.setAttribute("aria-hidden", "true");
      label.style.display = "none";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.setAttribute("switch", "");
      input.tabIndex = -1;
      label.append(input);
      document.body.append(label);
      tickLabel = label;
    }
  }
  tickLabel?.click();
}

/**
 * A small buzz on phones that can: Android through the vibration API (the
 * pattern as given), an iPhone as one tick, or two for a pattern.
 */
export function buzz(pattern: number | number[]): void {
  if (typeof navigator === "undefined") return;
  // Before the first tap the browser refuses (and logs it): a timer's buzz
  // (the drill's countdown) can come before one.
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive)
    return;
  if (typeof navigator.vibrate === "function") {
    navigator.vibrate(pattern);
    return;
  }
  if (typeof document === "undefined") return;
  iosTick();
  if (Array.isArray(pattern) && pattern.length > 1) {
    window.setTimeout(iosTick, 110);
  }
}

/**
 * Patterns in milliseconds. A phone's motor needs about 10 ms to be felt at
 * all; a miss is two beats so it reads as "no" without a look.
 */
export const BUZZ = {
  tap: 10,
  right: 18,
  miss: [28, 55, 28],
  done: [18, 70, 18, 70, 36],
};
