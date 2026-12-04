/**
 * `npm run scenes:explain [name...]`: a street scene's timeline, for
 * whoever writes its teaching (`teach` in `app/lib/lesson/street/scenes/`).
 * Times are the scene's own seconds (what `teach` is written in; the
 * lessons' lead-ins are added for you). For each scene it prints:
 *
 *  - which lessons play it, and how (PredictScene, HazardTap, WorkedExample);
 *  - its freeze, hazard window, flags, and when a hidden actor first shows;
 *  - for the story and every outcome: what each actor does (moving, slowing,
 *    stopped) second by second, crashes and near misses, and how close each
 *    came to your car;
 *  - the road's places (lanes, pavements, zebra, side road) for guides.
 *
 * With no names, every scene, briefly; `--json` for a machine.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { runHeadless } from "../app/lib/lesson/sim/headless";
import { LiveRun } from "../app/lib/lesson/sim/live-run";
import type { Track } from "../app/lib/lesson/sim/track";
import { sceneByName, STREET_SCENES } from "../app/lib/lesson/street/scenes";
import {
  outcomesOf,
  sightViews,
  STREET,
  streetPlan,
  type StreetScene,
} from "../app/lib/lesson/street/street";
import { rapierWorld } from "../test/support/rapier-world";

/** One run of a scene, played on the physics as a lesson plays it. */
async function play(scene: StreetScene, outcome: string | null) {
  const { rapier, world } = await rapierWorld();
  const run = new LiveRun(streetPlan(scene, outcome));
  // Who comes into sight when, noted as it plays.
  sightViews(scene, run);
  runHeadless(rapier, world, run);
  world.free();
  return run;
}

const root = join(import.meta.dirname, "..");
const args = process.argv.slice(2);
const json = args.includes("--json");
const names = args.filter((a) => !a.startsWith("--"));
const M = STREET.metre;

// Where each scene is played, from the lessons themselves.
const uses = new Map<string, string[]>();
const content = join(root, "app/content/theory");
for (const file of readdirSync(content, { recursive: true })) {
  const path = String(file);
  if (!path.endsWith(".mdx")) continue;
  const text = readFileSync(join(content, path), "utf8");
  for (const m of text.matchAll(
    /<(PredictScene|HazardTap|WorkedExample)\b[^>]*?\bscene="([^"]+)"/g,
  )) {
    const list = uses.get(m[2]!) ?? [];
    list.push(`${m[1]} in ${path.replace(/\.mdx$/, "")}`);
    uses.set(m[2]!, list);
  }
}

/** Speed (km/h) at sample i. */
function kmhAt(track: Track, i: number): number {
  const a = track[Math.max(0, i - 1)]!;
  const b = track[Math.min(track.length - 1, i + 1)]!;
  const dt = b.t - a.t;
  if (dt <= 0) return 0;
  return (Math.hypot(b.x - a.x, b.y - a.y) / M / dt) * 3.6;
}

/** What an actor does, in phases: "0.0-2.4 s 30 km/h, slowing to 0 at 3.1". */
function story(track: Track): string {
  const parts: string[] = [];
  let state = "";
  let from = 0;
  for (let i = 0; i < track.length; i += 1) {
    const v = kmhAt(track, i);
    const now = v < 1 ? "stopped" : "moving";
    if (now !== state) {
      if (state)
        parts.push(`${state} ${from.toFixed(1)}-${track[i]!.t.toFixed(1)}`);
      state = now;
      from = track[i]!.t;
    }
  }
  if (state) parts.push(`${state} ${from.toFixed(1)}-end`);
  return parts.join(", ");
}

function where(x: number, y: number): string {
  const r = STREET.road;
  const side =
    y < r.top
      ? "far pavement"
      : y > r.bottom
        ? "near pavement"
        : y < r.middle
          ? "your lane"
          : "oncoming lane";
  return `x ${Math.round(x)}, y ${Math.round(y)} (${side})`;
}

async function explain(name: string, scene: StreetScene) {
  const out: string[] = [];
  out.push(`\n=== ${name}: ${scene.label}`);
  out.push(`played by: ${(uses.get(name) ?? ["(no lesson)"]).join("; ")}`);
  out.push(
    `seconds ${scene.seconds}${
      scene.freeze !== undefined ? `, freeze at ${scene.freeze}` : ""
    }${
      scene.hazard
        ? `, hazard ${scene.hazard.actor} ${scene.hazard.from}-${scene.hazard.to}`
        : ""
    }${scene.light ? `, ${scene.light}` : ""}`,
  );
  const l = scene.layout;
  out.push(
    `road: lanes y ${STREET.lane.yours} (yours, driving +x) and ${STREET.lane.oncoming}; kerbs y ${STREET.road.top}/${STREET.road.bottom}; ` +
      `1 m = ${M} units${
        l.zebra ? `; zebra x ${l.zebra.x}..${l.zebra.x + l.zebra.width}` : ""
      }${
        l.sideRoad
          ? `; side road ${l.sideRoad.side} x ${l.sideRoad.x - l.sideRoad.width / 2}..${l.sideRoad.x + l.sideRoad.width / 2}`
          : ""
      }${
        l.stage ? `; stage x ${l.stage.from}..${l.stage.to}` : ""
      }${l.school ? `; school x ${l.school.x}` : ""}`,
  );
  out.push("actors:");
  for (const a of scene.actors) {
    const look = Object.entries(a.look)
      .map(([k, v]) => (v === true ? k : `${k} ${String(v)}`))
      .join(" ");
    out.push(
      `  ${a.id}: ${a.kind}, ${look}${a.mark ? ", MARKED" : ""}${scene.hidden?.includes(a.id) ? ", hidden" : ""}`,
    );
  }
  for (const outcome of outcomesOf(scene)) {
    const run = await play(scene, outcome);
    out.push(
      `-- ${outcome ? `outcome "${outcome}"` : "story"} (${run.seconds} s)`,
    );
    if (run.flag)
      out.push(`   flag: ${run.flag.text} at ${run.flag.at.toFixed(2)}`);
    if (!outcome && scene.hidden?.length) {
      for (const id of scene.hidden) {
        const t = run.notes[`seen:${id}`];
        out.push(
          t === undefined
            ? `   ${id} never seen from your seat`
            : `   ${id} first seen from your seat at ${t.toFixed(2)}`,
        );
      }
    }
    const you = run.tracks.you;
    for (const [id, track] of Object.entries(run.tracks)) {
      const first = track[0];
      if (!first) continue;
      const speeds = [];
      for (let s = 0; s <= run.seconds; s += 1) {
        const i = track.findIndex((k) => k.t >= s);
        if (i >= 0) speeds.push(Math.round(kmhAt(track, i)));
      }
      let close = "";
      if (you && id !== "you") {
        let best = Infinity;
        let at = 0;
        for (let i = 0; i < track.length; i += 1) {
          const a = you[i];
          const b = track[i];
          if (!a || !b) continue;
          const d = Math.hypot(a.x - b.x, a.y - b.y) / M;
          if (d < best) {
            best = d;
            at = b.t;
          }
        }
        close = `; nearest your car ${best.toFixed(1)} m (centres) at ${at.toFixed(1)}`;
      }
      const last = track.at(-1)!;
      out.push(
        `   ${id}: from ${where(first.x, first.y)} to ${where(last.x, last.y)}; ${story(track)}${close}`,
      );
      out.push(`      km/h each second: ${speeds.join(" ")}`);
    }
  }
  if (scene.teach) {
    out.push(`teach: watch "${scene.teach.watch}"`);
    for (const m of scene.teach.moments) {
      out.push(`   ${m.at}${m.actor ? ` on ${m.actor}` : ""}: ${m.text}`);
    }
  }
  return out.join("\n");
}

const list = names.length
  ? names.map((n) => {
      const scene = sceneByName(n);
      if (!scene) throw new Error(`No street scene "${n}"`);
      return [n, scene] as const;
    })
  : (Object.entries(STREET_SCENES) as [string, StreetScene][]);
if (json) {
  console.log(
    JSON.stringify(
      list.map(([n]) => ({ name: n, uses: uses.get(n) ?? [] })),
      null,
      2,
    ),
  );
} else {
  for (const [n, scene] of list) console.log(await explain(n, scene));
}
