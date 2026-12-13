/**
 * `npm run drill:voices`: the theory drill's voice clips (owner,
 * 2026-12-13), made with ElevenLabs into
 * `public/assets/theory-drill/sounds/<id>-q.mp3` (the question) and
 * `<id>-a.mp3` (its answer), and the lines between questions into
 * `banter/<instructor>/<moment>-<n>.mp3`.
 *
 * It should feel like drilling with your instructor, not a machine reading
 * the screen (owner, 2026-12-13): four Kenyan instructors from ElevenLabs'
 * voice library, two men and two women, each taking a few topics
 * (`INSTRUCTORS`). They say the instructor's words
 * (`app/data/theory-drill-instructor.ts`: the question as asked across the
 * car, the answer one sentence a point) and the lines between questions
 * (`BANTER`), each in every instructor's voice, so the one who asked is
 * the one who says "Quickly!". All English, in their own accents (owner,
 * 2026-12-13: the Swahili came out sounding foreign). Which voice says each
 * question, the words it said and each clip's version are kept in
 * `app/data/theory-drill-voices.json`,
 * so a re-run only makes what is missing or reworded; the app reads a copy
 * without the words, `app/data/theory-drill-clips.gen.json`. The version rides on
 * the clip's address (`?v=`, `drillAudio`), so phones fetch a remade clip
 * instead of the one the service worker kept.
 *
 * The key is ELEVENLABS_API_KEY in `.env.local`, read by this script alone.
 *
 *   npm run drill:voices                      make what is missing or changed
 *   npm run drill:voices -- --only msm,tired  just these questions
 *   npm run drill:voices -- --force           remake every clip
 *   npm run drill:voices -- --prune           delete clips no question plays
 *   npm run drill:voices -- --level           bring every clip to one loudness
 *                                             (and raise every version)
 *   npm run drill:voices -- --bump            raise every version only
 *
 * Needs ffmpeg: each clip is trimmed of silence and brought to one loudness.
 */
import { execFileSync, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  ALL_DRILL_QUESTIONS,
  type DrillTopicId,
} from "../app/data/theory-drill";
import {
  BANTER,
  type BanterMoment,
  INSTRUCTOR,
} from "../app/data/theory-drill-instructor";
import { level, SilentClip, TRIM } from "./voice-audio";

const ROOT = process.cwd();
const SOUNDS = join(ROOT, "public/assets/theory-drill/sounds");
const BANTER_DIR = join(SOUNDS, "banter");
const VOICES_FILE = join(ROOT, "app/data/theory-drill-voices.json");
const CLIPS_FILE = join(ROOT, "app/data/theory-drill-clips.gen.json");
const API = "https://api.elevenlabs.io";

type Voice = { id: string; name: string };

const MODEL = "eleven_multilingual_v2";

/**
 * The instructors (ElevenLabs voice library, added to the account by
 * their voice id) and the topics each one drills. A topic keeps one
 * instructor, so a run on it is one teacher's class.
 */
const INSTRUCTORS: (Voice & { topics: DrillTopicId[] })[] = [
  { name: "keith", id: "uLfPT2jUO3X81OwnftBP", topics: ["rules", "words"] },
  { name: "kevin", id: "Lu0MEEkGSbImpb3wVQ2m", topics: ["signs", "board"] },
  { name: "yna", id: "ijKilL5CnjXKMWDHOJH8", topics: ["control", "safety"] },
  {
    name: "melissa",
    id: "vvAVKSfmhooWDuKlWpfb",
    topics: ["licence", "emergencies", "car"],
  },
];

function instructorOf(topic: DrillTopicId): Voice {
  const found = INSTRUCTORS.find((i) => i.topics.includes(topic));
  if (!found) throw new Error(`No instructor drills ${topic}`);
  return found;
}
/**
 * `marks`: for an answer of more than one point, the second each point
 * starts at in its clip, so the player shows each as the voice reaches it.
 */
type Clip = { voice: string; text: string; v: number; marks?: number[] };
type Line = { text: string; v: number };
type VoicesFile = {
  clips: Record<string, Clip>;
  /** Each instructor's lines between questions, in `BANTER`'s order. */
  banter: Record<string, Partial<Record<BanterMoment, Line[]>>>;
};

const readJson = <T>(file: string): T =>
  JSON.parse(readFileSync(file, "utf8")) as T;
const writeJson = (file: string, data: unknown) =>
  writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);

function apiKey(): string {
  if (existsSync(join(ROOT, ".env.local"))) {
    process.loadEnvFile(join(ROOT, ".env.local"));
  }
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) {
    console.error(
      "No ELEVENLABS_API_KEY. Put it in .env.local (never committed), then run this again.",
    );
    process.exit(1);
  }
  return key;
}

/**
 * How a clip sits in the talk around it. ElevenLabs reads `previous` and
 * `next` (not charged) to say the clip as part of that flow: an aside said
 * as the lead-in to the answer, in the same breath and pitch, not as an
 * announcement on its own (owner, 2026-12-13: "the adlibs should feel like
 * adlibs", "no mismatch" with the answer).
 */
type Flow = { previous?: string; next?: string; aside?: boolean };

/**
 * One clip: ElevenLabs, then trimmed and levelled to mono MP3 by ffmpeg. A
 * one-word line in context sometimes comes back silent: it is asked again,
 * the last time on its own, and a clip still silent stops the run.
 */
async function speak(voice: Voice, text: string, out: string, flow: Flow = {}) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const alone = attempt === 2;
    const raw = await synthesize(
      voice,
      text,
      alone ? { aside: flow.aside } : flow,
    );
    try {
      level(raw, out, TRIM);
      return;
    } catch (error) {
      if (!(error instanceof SilentClip)) throw error;
      console.warn(`${voice.name}: "${text}" came back silent, asking again`);
    } finally {
      rmSync(raw, { force: true });
    }
  }
  throw new Error(`${voice.name}: "${text}" came back silent three times`);
}

async function synthesize(voice: Voice, text: string, flow: Flow) {
  const res = await fetch(
    `${API}/v1/text-to-speech/${voice.id}?output_format=mp3_44100_128`,
    {
      method: "POST",
      headers: { "xi-api-key": apiKey(), "content-type": "application/json" },
      body: JSON.stringify({
        text,
        model_id: MODEL,
        ...(flow.previous ? { previous_text: flow.previous } : {}),
        ...(flow.next ? { next_text: flow.next } : {}),
        // Looser and more expressive than a reader: a person talking. An
        // aside looser still and a touch quicker, thrown in, not read; the
        // same voice and likeness, so it matches what it leads into.
        voice_settings: {
          stability: flow.aside ? 0.3 : 0.4,
          similarity_boost: 0.8,
          style: flow.aside ? 0.5 : 0.35,
          use_speaker_boost: true,
          ...(flow.aside ? { speed: 1.06 } : {}),
        },
      }),
    },
  );
  if (!res.ok)
    throw new Error(`${voice.name}: ${res.status} ${await res.text()}`);
  const raw = join(tmpdir(), `drill-voice-${process.pid}.mp3`);
  writeFileSync(raw, Buffer.from(await res.arrayBuffer()));
  return raw;
}

const seconds = (n: number) => Math.round(n * 100) / 100;

/** A clip's length in seconds. */
function durationOf(file: string): number {
  const out = execFileSync(
    "ffprobe",
    ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file],
    { encoding: "utf8" },
  );
  return Number(out.trim());
}

/**
 * Where each of an answer's points starts in its clip: the voice pauses
 * between sentences, so the longest pauses inside the clip are the joins.
 * Where it ran the points together, each point's share of the letters
 * stands in.
 */
function marksOf(file: string, points: readonly string[]): number[] {
  // ffmpeg writes what silencedetect finds to stderr.
  const err = spawnSync(
    "ffmpeg",
    [
      ...["-hide_banner", "-nostats", "-i", file],
      ...["-af", "silencedetect=noise=-36dB:d=0.12", "-f", "null", "-"],
    ],
    { encoding: "utf8" },
  ).stderr;
  const length = durationOf(file);
  const gaps: { start: number; end: number }[] = [];
  let start: number | null = null;
  for (const line of err.split("\n")) {
    const s = /silence_start: (-?[\d.]+)/.exec(line);
    if (s) start = Number(s[1]);
    const e = /silence_end: ([\d.]+)/.exec(line);
    if (e && start !== null) {
      const end = Number(e[1]);
      // Pauses inside the clip only, never its lead-in or tail.
      if (start > 0.2 && end < length - 0.1) gaps.push({ start, end });
      start = null;
    }
  }
  const joins = points.length - 1;
  if (gaps.length >= joins) {
    const longest = [...gaps]
      .sort((a, b) => b.end - b.start - (a.end - a.start))
      .slice(0, joins)
      .sort((a, b) => a.start - b.start);
    return [0, ...longest.map((g) => seconds(g.end - 0.05))];
  }
  const letters = points.map((p) => p.length + 4);
  const total = letters.reduce((a, b) => a + b, 0);
  let sum = 0;
  return letters.map((n) => {
    const at = seconds((sum / total) * length);
    sum += n;
    return at;
  });
}

/**
 * What an aside is said between: the instructor's own questions and
 * answers, a different one for each line, so each is said as a lead-in to
 * (or a word after) the kind of thing it sits next to in a run.
 */
function flowOf(voice: Voice, moment: BanterMoment, n: number): Flow {
  const topics = INSTRUCTORS.find((i) => i.name === voice.name)?.topics ?? [];
  const mine = ALL_DRILL_QUESTIONS.filter((q) => topics.includes(q.topic));
  const pick = (k: number) => INSTRUCTOR[mine[k % mine.length]!.id]!;
  const here = pick(n * 3);
  const after = pick(n * 3 + 1);
  switch (moment) {
    case "first":
    case "next":
      return { aside: true, next: here.ask };
    case "hurry":
      return { aside: true, previous: here.ask };
    case "time":
    case "reveal":
      return { aside: true, previous: here.ask, next: here.tell };
    case "right":
    case "wrong":
    case "streak":
      return { aside: true, previous: here.tell, next: after.ask };
    default:
      return { aside: true, previous: here.tell };
  }
}

/** The words of a question's clip. */
function spoken(id: string, part: "q" | "a"): string {
  const lines = INSTRUCTOR[id];
  if (!lines) throw new Error(`No instructor lines for ${id}`);
  return part === "q" ? lines.ask : lines.tell;
}

/** Mark every answer clip of more than one point (cheap: no ElevenLabs). */
function markAll(data: VoicesFile) {
  for (const question of ALL_DRILL_QUESTIONS) {
    const clip = data.clips[`${question.id}-a`];
    const file = join(SOUNDS, `${question.id}-a.mp3`);
    if (!clip || !existsSync(file)) continue;
    if (question.answers.length < 2) delete clip.marks;
    else clip.marks = marksOf(file, question.answers);
  }
  writeJson(VOICES_FILE, data);
  // What the app plays from, without the words (they stay out of the
  // phone's download): each clip's version, voice and marks.
  const slim = {
    clips: Object.fromEntries(
      Object.entries(data.clips).map(([key, { voice, v, marks }]) => [
        key,
        marks ? { voice, v, marks } : { voice, v },
      ]),
    ),
    banter: Object.fromEntries(
      Object.entries(data.banter).map(([voice, moments]) => [
        voice,
        Object.fromEntries(
          Object.entries(moments).map(([moment, lines]) => [
            moment,
            lines!.map(({ v }) => v),
          ]),
        ),
      ]),
    ),
  };
  writeJson(CLIPS_FILE, slim);
  // In the house format, so the format check passes untouched.
  execFileSync("npx", ["prettier", "--write", VOICES_FILE, CLIPS_FILE], {
    stdio: "ignore",
  });
}

async function main() {
  const args = process.argv.slice(2);
  const flag = (name: string) => args.includes(`--${name}`);
  const at = args.indexOf("--only");
  const only = at >= 0 ? (args[at + 1] ?? "").split(",").filter(Boolean) : null;

  mkdirSync(SOUNDS, { recursive: true });
  const data: VoicesFile = existsSync(VOICES_FILE)
    ? readJson<VoicesFile>(VOICES_FILE)
    : { clips: {}, banter: {} };
  data.banter ??= {};

  /**
   * A clip whose file changed in place gets a new version: phones (and the
   * service worker) keep a `?v=` address for good, so without one they go
   * on playing the copy they had, or a broken one saved while the file was
   * being rewritten (owner, 2026-12-13: "some don't have the voices").
   */
  const bumpAll = () => {
    for (const clip of Object.values(data.clips)) clip.v++;
    for (const moments of Object.values(data.banter))
      for (const lines of Object.values(moments)) for (const l of lines!) l.v++;
  };

  // Every clip's version raised, the files untouched (after they changed
  // some other way).
  if (flag("bump")) {
    bumpAll();
    markAll(data);
    console.log("every clip's version raised");
    return;
  }

  // Bring every recorded clip to the one loudness (no ElevenLabs credit).
  if (flag("level")) {
    const files = [
      ...readdirSync(SOUNDS)
        .filter((f) => /-[qa]\.mp3$/.test(f))
        .map((f) => join(SOUNDS, f)),
      ...(existsSync(BANTER_DIR) ? readdirSync(BANTER_DIR) : []).flatMap(
        (dir) =>
          readdirSync(join(BANTER_DIR, dir)).map((f) =>
            join(BANTER_DIR, dir, f),
          ),
      ),
    ];
    for (const file of files) level(file, file);
    console.log(`${files.length} clips levelled`);
    bumpAll();
    markAll(data);
    return;
  }

  if (flag("prune")) {
    const played = new Set(
      ALL_DRILL_QUESTIONS.flatMap((q) => [`${q.id}-q.mp3`, `${q.id}-a.mp3`]),
    );
    for (const file of readdirSync(SOUNDS)) {
      // Voice clips only: the sound effects (`fx-*.mp3`) live here too.
      if (/-[qa]\.mp3$/.test(file) && !played.has(file)) {
        rmSync(join(SOUNDS, file));
        console.log(`deleted ${file}`);
      }
    }
    for (const key of Object.keys(data.clips)) {
      if (!played.has(`${key}.mp3`)) delete data.clips[key];
    }
    // Banter of an instructor who left, or a line past the end of its list.
    for (const dir of existsSync(BANTER_DIR) ? readdirSync(BANTER_DIR) : []) {
      const keep = INSTRUCTORS.some((i) => i.name === dir);
      for (const file of readdirSync(join(BANTER_DIR, dir))) {
        const m = /^(\w+)-(\d+)\.mp3$/.exec(file);
        const lines = m ? BANTER[m[1] as BanterMoment] : undefined;
        if (!keep || !lines || Number(m![2]) >= lines.length) {
          rmSync(join(BANTER_DIR, dir, file));
          console.log(`deleted banter/${dir}/${file}`);
        }
      }
    }
    markAll(data);
    return;
  }

  const force = flag("force");
  let made = 0;
  for (const question of ALL_DRILL_QUESTIONS) {
    if (only && !only.includes(question.id)) continue;
    const voice = instructorOf(question.topic);
    for (const part of ["q", "a"] as const) {
      const key = `${question.id}-${part}`;
      const text = spoken(question.id, part);
      const before = data.clips[key];
      const out = join(SOUNDS, `${key}.mp3`);
      const current =
        before?.text === text && before.voice === voice.name && existsSync(out);
      if (current && !force && !only) continue;
      await speak(voice, text, out);
      data.clips[key] = { voice: voice.name, text, v: (before?.v ?? 0) + 1 };
      writeJson(VOICES_FILE, data);
      made++;
      console.log(`${key}  ${voice.name}  "${text}"`);
    }
  }
  // The lines between questions, in every instructor's voice.
  if (!only || only.includes("banter")) {
    for (const voice of INSTRUCTORS) {
      const mine = (data.banter[voice.name] ??= {});
      mkdirSync(join(BANTER_DIR, voice.name), { recursive: true });
      for (const [moment, lines] of Object.entries(BANTER) as [
        BanterMoment,
        readonly string[],
      ][]) {
        const had = mine[moment] ?? [];
        const now: Line[] = [];
        // One at a time: the plan allows few requests at once.
        for (const [n, text] of lines.entries()) {
          const out = join(BANTER_DIR, voice.name, `${moment}-${n}.mp3`);
          const before = had[n];
          if (before?.text === text && existsSync(out) && !force) {
            now.push(before);
            continue;
          }
          await speak(voice, text, out, flowOf(voice, moment, n));
          made++;
          console.log(`banter/${voice.name}/${moment}-${n}  "${text}"`);
          now.push({ text, v: (before?.v ?? 0) + 1 });
        }
        mine[moment] = now;
        writeJson(VOICES_FILE, data);
      }
    }
  }
  markAll(data);
  console.log(`${made} clip${made === 1 ? "" : "s"} made, answers marked`);
}

await main();
