/**
 * Audio for the road-sign trainers, client-only, two flavours:
 *
 *   • one-shot **SFX** (whoosh / reveal / correct / wrong / complete), files in
 *     `public/assets/sounds/`;
 *   • the per-sign **voice** clips authored into a board (`audioSrc`, under
 *     `public/assets/road-signs/sounds/`).
 *
 * Everything plays through one Web Audio context, not an `<audio>` element per
 * clip. Mobile browsers (iOS Safari above all) only let an element play from a
 * timer if that same element was played inside a tap first, and the trainers
 * reveal on a timer with clips created a few signs ahead, so per-element audio
 * went silent and only "Replay sound" worked. A context is unlocked once, by any
 * tap, and then plays anything from anywhere. Clips are fetched and decoded
 * ahead of time ({@link warmVoice}); one that's late just plays late.
 *
 * All exports no-op on the server.
 */

type Ctx = AudioContext;

let ctx: Ctx | null = null;
let unlockInstalled = false;

function getCtx(): Ctx | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  return ctx;
}

/** Resume the context on every user gesture (iOS also re-suspends it after a
 *  call or a trip to the lock screen). Capture phase, so it runs before any
 *  handler that starts a run and schedules sound on a timer. */
function installUnlock() {
  if (unlockInstalled || typeof window === "undefined") return;
  unlockInstalled = true;
  // Without this, iOS routes Web Audio through the ringer and the silent switch
  // mutes it. Safari 16.4+; ignored elsewhere.
  try {
    const session = (
      navigator as unknown as { audioSession?: { type: string } }
    ).audioSession;
    if (session) session.type = "playback";
  } catch {
    /* ignore */
  }
  const unlock = () => {
    const c = getCtx();
    if (!c || c.state === "running") return;
    void c.resume().catch(() => {});
    // Older iOS only unlocks once a sound actually starts inside the gesture.
    try {
      const src = c.createBufferSource();
      src.buffer = c.createBuffer(1, 1, 22050);
      src.connect(c.destination);
      src.start(0);
    } catch {
      /* ignore */
    }
  };
  for (const type of ["pointerdown", "touchend", "keydown", "click"]) {
    window.addEventListener(type, unlock, { capture: true, passive: true });
  }
}

installUnlock();

// ---- decoding cache -----------------------------------------------------------
const buffers = new Map<string, Promise<AudioBuffer | null>>();

function loadBuffer(src: string): Promise<AudioBuffer | null> {
  const c = getCtx();
  if (!c) return Promise.resolve(null);
  let p = buffers.get(src);
  if (!p) {
    p = fetch(src)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
      .then(
        (data) =>
          // Callback form too: older Safari has no promise-returning decode.
          new Promise<AudioBuffer>((resolve, reject) =>
            c.decodeAudioData(data, resolve, reject),
          ),
      )
      .catch(() => {
        buffers.delete(src); // let a later call retry
        return null;
      });
    buffers.set(src, p);
  }
  return p;
}

function startBuffer(
  buffer: AudioBuffer,
  volume: number,
): AudioBufferSourceNode | null {
  const c = getCtx();
  if (!c) return null;
  if (c.state !== "running") void c.resume().catch(() => {});
  try {
    const source = c.createBufferSource();
    source.buffer = buffer;
    const gain = c.createGain();
    gain.gain.value = volume;
    source.connect(gain).connect(c.destination);
    source.start(0);
    return source;
  } catch {
    return null;
  }
}

function stopSource(source: AudioBufferSourceNode | null) {
  if (!source) return;
  try {
    source.stop();
  } catch {
    /* already stopped */
  }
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
const sfxPlaying = new Map<SfxName, AudioBufferSourceNode>();
/** How loud an SFX plays while a sign's name is being said. */
const VOICE_DUCK = 0.4;
// Bumped by stopAllSfx, so a clip still decoding when you pause stays quiet.
let sfxGen = 0;

/** Play a one-shot SFX (restarts it if already playing). */
export function playSfx(name: SfxName, volume?: number): void {
  const gen = sfxGen;
  void loadBuffer(SOUNDS[name]).then((buffer) => {
    if (!buffer || gen !== sfxGen) return;
    stopSource(sfxPlaying.get(name) ?? null);
    // Under a name being said, a tap or a chime steps back, so the word
    // is never lost under the click that answered it.
    const level = volume ?? QUIET[name] ?? SFX_VOLUME;
    const source = startBuffer(buffer, voiceSrc ? level * VOICE_DUCK : level);
    if (source) sfxPlaying.set(name, source);
  });
}

/** Stop every SFX (call on pause / exit). */
export function stopAllSfx(): void {
  sfxGen++;
  for (const source of sfxPlaying.values()) stopSource(source);
  sfxPlaying.clear();
}

// ---- per-sign voice clips ---------------------------------------------------
let currentVoice: AudioBufferSourceNode | null = null;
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

/** Be told when a clip starts or stops (`useSyncExternalStore`). */
export function subscribeVoice(listener: () => void): () => void {
  voiceListeners.add(listener);
  return () => voiceListeners.delete(listener);
}

/** The clip asked for and still sounding (or loading), if any. */
export function voiceNow(): string | null {
  return voiceSrc;
}

/**
 * Play a sign's voice clip, stopping whichever clip is already playing.
 * `onEnd` runs when this clip has finished by itself (or could not play),
 * never when another clip or a stop cut it short: a caller waiting to go
 * on after a name is never told to go while a newer one is talking.
 */
export function playVoice(
  src: string | null | undefined,
  onEnd?: () => void,
): void {
  stopVoice();
  if (!src) {
    onEnd?.();
    return;
  }
  const gen = voiceGen;
  setVoiceSrc(src);
  void loadBuffer(src).then((buffer) => {
    if (gen !== voiceGen) return;
    const source = buffer ? startBuffer(buffer, 1) : null;
    if (!source) {
      setVoiceSrc(null);
      onEnd?.();
      return;
    }
    currentVoice = source;
    source.onended = () => {
      if (gen !== voiceGen) return;
      setVoiceSrc(null);
      onEnd?.();
    };
  });
}

/** Fetch and decode a clip, resolved once it can play at once (or failed). */
export function loadVoice(src: string | null | undefined): Promise<boolean> {
  if (!src) return Promise.resolve(false);
  return loadBuffer(src).then(Boolean);
}

/** Stop the voice clip currently playing, if any. */
export function stopVoice(): void {
  voiceGen++;
  stopSource(currentVoice);
  currentVoice = null;
  setVoiceSrc(null);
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
  for (const name of names) void loadBuffer(SOUNDS[name]);
}

/** Start fetching and decoding a sign's voice clip ahead of its reveal. */
export function warmVoice(src: string | null | undefined): void {
  if (src) void loadBuffer(src);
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
