/**
 * How every recorded voice clip is finished (the theory drill's, the road
 * signs'): trimmed of silence and brought to one loudness, the same way for
 * a one-word aside as for a long answer, so voices played one after another
 * sit at the same level. Needs ffmpeg.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { renameSync } from "node:fs";

/** The clip came back with nothing in it: ask for it again. */
export class SilentClip extends Error {}

export const TRIM =
  "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05," +
  "areverse," +
  "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.12," +
  "areverse";
const LOUDNESS = "I=-17:TP=-1.5:LRA=11";
/**
 * Speech has sharp peaks: without taming them first, the true-peak limit
 * stops the gain short and a clip stays quieter than the rest. A gentle
 * compressor and a peak limiter, as a voice-over is mixed, then one gain.
 */
const EVEN =
  "acompressor=threshold=-24dB:ratio=2.5:attack=6:release=120:makeup=1";
/**
 * Speech in mono at 64 kbps: no ear tells it from 96 here, and every clip is
 * a third smaller to download (and to serve from Netlify).
 */
const VOICE_BITRATE = "64k";
/** The level every clip is brought to (LUFS), its peaks then caught at -1.5 dB. */
const TARGET_LUFS = -17;

/**
 * To one loudness, the same way for a one-word aside as for a long
 * answer: measured first, then one gain for the whole clip.
 * Single-pass loudnorm rides the level of a clip as it goes, and judges a
 * short one badly, so an aside and the answer after it came out unlike.
 */
export function level(input: string, out: string, before = "") {
  const pre = `${before ? `${before},` : ""}${EVEN},`;
  const measured = spawnSync(
    "ffmpeg",
    [
      ...["-hide_banner", "-nostats", "-i", input],
      ...["-af", `${pre}loudnorm=${LOUDNESS}:print_format=json`],
      ...["-f", "null", "-"],
    ],
    { encoding: "utf8" },
  ).stderr;
  // The measure is the last {...} ffmpeg prints; log lines may follow it.
  const found = measured.match(/\{[^{}]*\}/g)?.at(-1);
  if (!found) throw new Error(`No loudness measured for ${input}`);
  const json = JSON.parse(found) as Record<string, string>;
  // Nothing but silence (or nothing left after the trim).
  if (!Number.isFinite(Number(json.input_i)) || Number(json.input_i) < -60) {
    throw new SilentClip(input);
  }
  // One gain to the target, then a limiter for the peaks it lifts: the
  // loudness filter's own peak check would stop the gain short.
  const gain = (TARGET_LUFS - Number(json.input_i)).toFixed(2);
  const second = `${pre}volume=${gain}dB,alimiter=limit=0.84:attack=2:release=50:level=false`;
  const tmp = `${out}.tmp.mp3`;
  execFileSync(
    "ffmpeg",
    [
      ...["-y", "-loglevel", "error", "-i", input, "-af", second],
      ...[
        "-ac",
        "1",
        "-ar",
        "44100",
        "-c:a",
        "libmp3lame",
        "-b:a",
        VOICE_BITRATE,
      ],
      ...["-map_metadata", "-1", tmp],
    ],
    { stdio: "inherit" },
  );
  renameSync(tmp, out);
}
