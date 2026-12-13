/**
 * The theory drill's steps: the question is read, then the timer runs,
 * then the answer; a miss comes back in the same run and the run ends once
 * every question in it was known. The instructor's lines between them are
 * left to chance in the app; here chance says no unless a test says yes.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sent = vi.hoisted(() => [] as { name: string; args: unknown }[]);
const voice = vi.hoisted(() => ({
  played: [] as (string | undefined)[],
  end: null as null | (() => void),
  released: 0,
}));

vi.mock("./analytics", () => ({
  analytics: new Proxy(
    {},
    {
      get: (_, name: string) => (args: unknown) => sent.push({ name, args }),
    },
  ),
}));
vi.mock("./practice-streak", () => ({ bumpPracticeStreak: () => {} }));
const events = vi.hoisted(
  () => [] as { kind: string; fields: { payload?: unknown } }[],
);
vi.mock("./progress/events/emit", () => ({
  emitEvent: (kind: string, fields: { payload?: unknown }) =>
    events.push({ kind, fields }),
}));
const buzzes = vi.hoisted(() => ({ n: 0 }));

vi.mock("./sounds", () => ({
  BUZZ: {},
  buzz: () => {
    buzzes.n++;
  },
  playSfx: () => {},
  stopAllSfx: () => {},
  releaseVoices: () => {
    voice.released++;
  },
  warmSfx: () => {},
  warmVoice: () => {},
  stopVoice: () => {
    voice.end = null;
  },
  playVoice: (src: string | undefined, onEnd?: () => void) => {
    voice.played.push(src);
    voice.end = onEnd ?? null;
  },
}));

const { drillMarks, useDrillStore } = await import("./theory-drill-store");
const store = () => useDrillStore.getState();

/** A grade, and its beat on the card (chance says no word), then the next question. */
function gradeAndGo(result: "knew" | "missed") {
  store().grade(result);
  expect(store().phase).toBe("graded");
  // The mark alone, then its way out, then the next card.
  vi.advanceTimersByTime(1_300);
}

/** The card comes in, the instructor's opening line ends, they pause, the question is read. */
function hearQuestion() {
  vi.advanceTimersByTime(420);
  voice.end?.();
  vi.advanceTimersByTime(1_000);
  voice.end?.();
}

describe("the theory drill", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    sent.length = 0;
    voice.played.length = 0;
    buzzes.n = 0;
    useDrillStore.setState({ progress: {} });
    store().setSetting({
      playAudio: true,
      thinkSeconds: 8,
      order: "sequential",
      topics: [],
    });
  });
  afterEach(() => {
    store().exit();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("opens with the instructor, reads the question, then starts the timer, then reads the answer", () => {
    store().start({ kind: "drill", ids: ["msm"] });
    expect(store().phase).toBe("asking");
    // Nothing over the card's way in; then "Okay, let's start." in the
    // voice of the one who asks it.
    expect(voice.played).toEqual([]);
    vi.advanceTimersByTime(420);
    expect(voice.played.at(-1)).toMatch(/\/banter\/\w+\/first-\d\.mp3/);
    voice.end?.();
    vi.advanceTimersByTime(1_000);
    expect(voice.played.at(-1)).toMatch(/\/msm-q\.mp3/);

    // The timer waits for the reading to end.
    vi.advanceTimersByTime(30_000);
    expect(store().phase).toBe("asking");
    voice.end?.();
    expect(store().phase).toBe("thinking");

    vi.advanceTimersByTime(7_999);
    expect(store().phase).toBe("thinking");
    vi.advanceTimersByTime(1);
    expect(store().phase).toBe("revealed");
    expect(voice.played.at(-1)).toMatch(/\/msm-a\.mp3/);
  });

  it("counts each graded question in the learner's practice", () => {
    events.length = 0;
    store().start({ kind: "drill", ids: ["msm"] });
    store().revealNow();
    gradeAndGo("missed");
    expect(events).toEqual([
      {
        kind: "drill_graded",
        fields: { payload: { question: "msm", result: "missed", box: 0 } },
      },
    ]);
  });

  it("shows the answer at once when asked, even mid-reading", () => {
    store().start({ kind: "drill", ids: ["msm"] });
    store().revealNow();
    expect(store().phase).toBe("revealed");
  });

  it("brings a miss back in the same run, and ends once all are known", () => {
    store().start({ kind: "drill", ids: ["msm", "tired"] });
    store().revealNow();
    gradeAndGo("missed");
    expect(store().queue.map((q) => q.id)).toEqual(["msm", "tired", "msm"]);
    expect(store().phase).toBe("asking");

    store().revealNow();
    gradeAndGo("knew");
    store().revealNow();
    gradeAndGo("knew");
    expect(store().phase).toBe("complete");
    expect(store().runMissed).toEqual(["msm"]);
    expect(store().progress.tired?.box).toBe(1);
    expect(sent.find((e) => e.name === "drillCompleted")?.args).toMatchObject({
      questions: 2,
      knew_first_try: 1,
      miss_count: 1,
    });
  });

  it("without the voice, gives a moment to read before the timer", () => {
    store().setSetting({ playAudio: false });
    store().start({ kind: "drill", ids: ["msm"] });
    expect(voice.played).toEqual([]);
    vi.advanceTimersByTime(900);
    expect(store().phase).toBe("thinking");
  });

  it("starts a paused question again from its reading", () => {
    store().start({ kind: "drill", ids: ["msm"] });
    hearQuestion();
    vi.advanceTimersByTime(5_000);
    store().pause();
    vi.advanceTimersByTime(60_000);
    expect(store().phase).toBe("thinking");
    store().resume();
    expect(store().phase).toBe("asking");
    // Straight to the question: no second greeting.
    expect(voice.played.at(-1)).toMatch(/\/msm-q\.mp3/);
  });

  it("plays a round of ten from the whole bank", () => {
    store().start();
    expect(store().queue).toHaveLength(10);
  });

  it("shows the answer's points one at a time, as the voice reaches each", () => {
    // MSM's answer is three points: Mirror, Signal, Manoeuvre.
    const marks = drillMarks("msm")!;
    expect(marks).toHaveLength(3);
    store().start({ kind: "drill", ids: ["msm"] });
    store().revealNow();
    expect(store().shown).toBe(1);
    vi.advanceTimersByTime(marks[1]! * 1000);
    expect(store().shown).toBe(2);
    vi.advanceTimersByTime((marks[2]! - marks[1]!) * 1000);
    expect(store().shown).toBe(3);
  });

  it("shows them one after another when nothing is read aloud, or all at once when asked", () => {
    store().setSetting({ playAudio: false });
    store().start({ kind: "drill", ids: ["msm"] });
    store().revealNow();
    expect(store().shown).toBe(1);
    vi.advanceTimersByTime(450);
    expect(store().shown).toBe(2);
    store().showAll();
    expect(store().shown).toBe(3);
  });

  it("ticks the last three seconds of the timer", () => {
    store().start({ kind: "drill", ids: ["msm"] });
    hearQuestion();
    vi.advanceTimersByTime(4_999);
    expect(buzzes.n).toBe(0);
    vi.advanceTimersByTime(1);
    expect(buzzes.n).toBe(1);
    vi.advanceTimersByTime(2_000);
    expect(buzzes.n).toBe(3);
  });

  it("talks like an instructor when chance says yes: hurry, time, a word on the grade, never the same line twice running", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    store().start({ kind: "drill", ids: ["msm", "tired"] });
    hearQuestion();
    // "Quickly!" near the end of the timer.
    vi.advanceTimersByTime(8_000 - 2_800);
    expect(voice.played.at(-1)).toMatch(/\/hurry-\d\.mp3/);
    // Time: "Time is up." before the answer.
    vi.advanceTimersByTime(2_800);
    expect(store().phase).toBe("revealed");
    expect(voice.played.at(-1)).toMatch(/\/time-\d\.mp3/);
    voice.end?.();
    vi.advanceTimersByTime(400);
    expect(voice.played.at(-1)).toMatch(/\/msm-a\.mp3/);

    // Knew it: the mark stays on this card; the instructor's word comes
    // after the grade's sound, not over it.
    store().grade("knew");
    expect(store().phase).toBe("graded");
    vi.advanceTimersByTime(379);
    expect(voice.played.at(-1)).toMatch(/\/msm-a\.mp3/);
    vi.advanceTimersByTime(1);
    expect(voice.played.at(-1)).toMatch(/\/right-\d\.mp3/);
    // However long the word, the next card waits for it.
    vi.advanceTimersByTime(10_000);
    expect(store().phase).toBe("graded");
    expect(store().pos).toBe(0);
    voice.end?.();
    // A pause, the mark goes, and only then the next card.
    vi.advanceTimersByTime(350);
    expect(store().markShown).toBe(false);
    expect(store().pos).toBe(0);
    vi.advanceTimersByTime(350);
    // The next card comes in, and nothing is said over its way in.
    expect(store().pos).toBe(1);
    expect(store().phase).toBe("asking");
    expect(voice.played.at(-1)).toMatch(/\/right-\d\.mp3/);
    vi.advanceTimersByTime(420);
    expect(voice.played.at(-1)).toMatch(/\/next-\d\.mp3/);
    voice.end?.();
    vi.advanceTimersByTime(400);
    expect(voice.played.at(-1)).toMatch(/\/tired-q\.mp3/);

    // Asked for the answer: no "time".
    store().revealNow();
    expect(voice.played.at(-1)).toMatch(/\/tired-a\.mp3/);
    store().grade("missed");
    vi.advanceTimersByTime(380);
    expect(voice.played.at(-1)).toMatch(/\/wrong-\d\.mp3/);
  });
});
