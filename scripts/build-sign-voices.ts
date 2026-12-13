/**
 * `npm run signs:voices`: every Pelican sign's voice clip, made with
 * ElevenLabs, into `public/assets/road-signs/sounds/<code>.mp3`. A clip says
 * the sign's name (owner, 2026-12-12), in one of a few voices taken in turn so
 * the set sounds like a group of people rather than one: the theory drill's
 * four Kenyan instructors (owner, 2026-12-13: "I'm liking the kenyan sound",
 * the British stock voices replaced).
 *
 * The voices, and which voice says each sign, are kept in
 * `app/data/road-sign-voices.json`, so a re-run keeps every sign's voice and
 * only makes what is missing or changed. Each clip carries a version, put on
 * its `audioSrc` (`?v=`) in `road-signs-pelican.json` and
 * `road-signs-3d.json`, so phones fetch a remade clip instead of the one the
 * service worker kept.
 *
 * The key is ELEVENLABS_API_KEY in `.env.local`, read by this script alone:
 * it is not one of the app's settings, and never goes to Netlify or Supabase.
 *
 *   npm run signs:voices -- --find [words]    library voices to choose from
 *   npm run signs:voices -- --sample          one clip per voice, to listen to
 *   npm run signs:voices                      make what is missing or changed
 *   npm run signs:voices -- --only W.1,1.36   just these signs
 *   npm run signs:voices -- --force           remake every clip
 *   npm run signs:voices -- --prune           delete clips no sign plays
 *   npm run signs:voices -- --level           level every clip again (free),
 *                                             raising every version
 *   npm run signs:voices -- --bump            raise every version only
 *   (then `npm run build:lab-signs`, for the labs' road signs)
 *
 * Needs ffmpeg: each clip is finished as the drill's are
 * (`scripts/voice-audio.ts`), so every voice sits at the same level.
 */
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

import { level, SilentClip, TRIM } from "./voice-audio";

const ROOT = process.cwd();
const SOUNDS = join(ROOT, "public/assets/road-signs/sounds");
const SOUNDS_URL = "/assets/road-signs/sounds";
const VOICES_FILE = join(ROOT, "app/data/road-sign-voices.json");
const PELICAN_FILE = join(ROOT, "app/data/road-signs-pelican.json");
const SIGNS_3D_FILE = join(ROOT, "app/data/road-signs-3d.json");
const API = "https://api.elevenlabs.io";

type Voice = { id: string; name: string; about?: string };
type Clip = { voice: string; text: string; v: number };
type VoicesFile = {
  model: string;
  voices: Voice[];
  /** Words to say instead of the sign's name, where the name reads badly aloud. */
  say: Record<string, string>;
  clips: Record<string, Clip>;
};
type Sign = { code?: string; name: string; audioSrc?: string };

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

async function api(path: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      "xi-api-key": apiKey(),
      "content-type": "application/json",
      ...init.headers,
    },
  });
  if (!res.ok) {
    throw new Error(`${path}: ${res.status} ${await res.text()}`);
  }
  return res;
}

/** Library voices with a Kenyan or East African accent, and your own. */
async function find(words: string) {
  type Shared = {
    voice_id: string;
    public_owner_id: string;
    name: string;
    gender?: string;
    age?: string;
    accent?: string;
    description?: string;
    preview_url?: string;
  };
  const searches = words
    ? [`search=${encodeURIComponent(words)}`]
    : ["accent=kenyan", "search=kenyan", "search=east%20african"];
  const seen = new Set<string>();
  for (const query of searches) {
    const res = await api(
      `/v1/shared-voices?page_size=30&language=en&${query}`,
    );
    const { voices } = (await res.json()) as { voices: Shared[] };
    for (const v of voices) {
      if (seen.has(v.voice_id)) continue;
      seen.add(v.voice_id);
      console.log(
        `${v.name} · ${v.gender ?? "?"} · ${v.age ?? "?"} · ${v.accent ?? "?"}\n` +
          `  voice ${v.voice_id}  owner ${v.public_owner_id}\n` +
          `  ${(v.description ?? "").slice(0, 120)}\n` +
          `  preview ${v.preview_url ?? "none"}`,
      );
    }
  }
  const mine = (await (await api("/v2/voices?page_size=100")).json()) as {
    voices: { voice_id: string; name: string; category?: string }[];
  };
  console.log("\nIn your voices:");
  for (const v of mine.voices) {
    console.log(`  ${v.name} (${v.category ?? "?"}) ${v.voice_id}`);
  }
}

/**
 * One clip: ElevenLabs, then trimmed and levelled to mono MP3. A short name
 * sometimes comes back silent: it is asked again, and a third silent one
 * stops the run.
 */
async function speak(voice: Voice, text: string, model: string, out: string) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await api(
      `/v1/text-to-speech/${voice.id}?output_format=mp3_44100_128`,
      {
        method: "POST",
        body: JSON.stringify({
          text,
          model_id: model,
          // A clear name said by a person, not a reader: the drill's settings.
          voice_settings: {
            stability: 0.45,
            similarity_boost: 0.8,
            style: 0.3,
            use_speaker_boost: true,
          },
        }),
      },
    );
    const raw = join(tmpdir(), `sign-voice-${process.pid}.mp3`);
    writeFileSync(raw, Buffer.from(await res.arrayBuffer()));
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

/** Point each sign's `audioSrc` at its clip and version, in both trainers. */
function linkClips(file: string, list: "regions" | "signs", data: VoicesFile) {
  const board = readJson<Record<string, Sign[]>>(file);
  for (const sign of board[list] ?? []) {
    const clip = sign.code ? data.clips[sign.code] : undefined;
    if (clip) sign.audioSrc = `${SOUNDS_URL}/${sign.code}.mp3?v=${clip.v}`;
  }
  writeJson(file, board);
}

async function main() {
  const args = process.argv.slice(2);
  const flag = (name: string) => args.includes(`--${name}`);
  const value = (name: string) => {
    const at = args.indexOf(`--${name}`);
    return at >= 0 ? (args[at + 1] ?? "") : undefined;
  };

  if (flag("find")) {
    const words = value("find") ?? "";
    return find(words.startsWith("--") ? "" : words);
  }

  const data = readJson<VoicesFile>(VOICES_FILE);
  if (data.voices.length === 0) {
    console.error(
      `No voices in ${VOICES_FILE}. Pick some with --find, add them to your ElevenLabs voices, and list them there.`,
    );
    process.exit(1);
  }
  const voiceByName = new Map(data.voices.map((v) => [v.name, v]));

  if (flag("sample")) {
    const dir = join(tmpdir(), "driverush-sign-voices");
    mkdirSync(dir, { recursive: true });
    for (const voice of data.voices) {
      const out = join(dir, `${voice.name}.mp3`);
      await speak(voice, "Priority over oncoming traffic", data.model, out);
      console.log(out);
    }
    return;
  }

  const signs = readJson<{ regions: Sign[] }>(PELICAN_FILE).regions;

  if (flag("level")) {
    const files = readdirSync(SOUNDS).filter((f) => f.endsWith(".mp3"));
    for (const file of files) level(join(SOUNDS, file), join(SOUNDS, file));
    console.log(`${files.length} clips levelled`);
  }
  // A clip whose file changed in place gets a new version, or phones keep
  // the copy they had (`?v=` addresses are kept for good).
  if (flag("level") || flag("bump")) {
    for (const clip of Object.values(data.clips)) clip.v++;
    writeJson(VOICES_FILE, data);
    linkClips(PELICAN_FILE, "regions", data);
    linkClips(SIGNS_3D_FILE, "signs", data);
    console.log("every clip's version raised");
    return;
  }

  if (flag("prune")) {
    const played = new Set(signs.map((s) => `${s.code}.mp3`));
    for (const file of readdirSync(SOUNDS)) {
      if (file.endsWith(".mp3") && !played.has(file)) {
        rmSync(join(SOUNDS, file));
        console.log(`deleted ${file}`);
      }
    }
    return;
  }

  const only = value("only")?.split(",").filter(Boolean);
  const force = flag("force");
  let made = 0;
  for (const [i, sign] of signs.entries()) {
    const code = sign.code;
    if (!code || (only && !only.includes(code))) continue;
    const text = data.say[code] ?? sign.name;
    const before = data.clips[code];
    // Neighbours on the chart get different voices; a sign keeps the one it has.
    const voice =
      (before && voiceByName.get(before.voice)) ??
      data.voices[i % data.voices.length]!;
    const out = join(SOUNDS, `${code}.mp3`);
    const current =
      before?.text === text && before.voice === voice.name && existsSync(out);
    if (current && !force && !only) continue;
    await speak(voice, text, data.model, out);
    data.clips[code] = { voice: voice.name, text, v: (before?.v ?? 1) + 1 };
    writeJson(VOICES_FILE, data);
    made++;
    console.log(`${code}  ${voice.name}  "${text}"`);
  }

  linkClips(PELICAN_FILE, "regions", data);
  linkClips(SIGNS_3D_FILE, "signs", data);
  console.log(`${made} clip${made === 1 ? "" : "s"} made`);
}

await main();
