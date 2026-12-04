/**
 * Every street scene teaches (`SceneTeach`): it says where to look before
 * it plays, and has at least one moment that is slowed down and captioned
 * once the learner has answered. What it names exists, its times fall in
 * the run, its words fit on a phone and read like a person wrote them.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { STREET_SCENES } from "./scenes";
import type { StreetScene } from "./street";

/** Longest words over the road (a caption) and over the scene (the watch line). */
const CAPTION = 34;
const WATCH = 60;

const scenes = Object.entries(STREET_SCENES) as [string, StreetScene][];

/** The scenes a prediction plays: they say where to look first. */
const predicted = new Set<string>();
const content = join(import.meta.dirname, "../../../content/theory");
for (const file of readdirSync(content, { recursive: true })) {
  if (!String(file).endsWith(".mdx")) continue;
  const text = readFileSync(join(content, String(file)), "utf8");
  for (const m of text.matchAll(/<PredictScene\b[^>]*?\bscene="([^"]+)"/g)) {
    predicted.add(m[1]!);
  }
}

describe("every street scene teaches", () => {
  it.each(scenes)("%s", (name, scene) => {
    const teach = scene.teach;
    expect(teach, "has teach").toBeDefined();
    if (!teach) return;
    const problems: string[] = [];
    const ids = new Set(scene.actors.map((a) => a.id));
    const longest = Math.max(
      scene.seconds,
      ...Object.values(scene.outcomes ?? {}).map((o) => o.seconds ?? 0),
    );
    if (predicted.has(name) && !teach.watch) {
      problems.push("a prediction plays it: no watch line");
    }
    const words = [
      ...(teach.watch !== undefined ? [teach.watch] : []),
      ...teach.moments.map((m) => m.text),
    ];
    for (const g of teach.guides ?? [])
      if (g.kind !== "gap") words.push(g.text);
    for (const w of words) {
      if (/—/.test(w)) problems.push(`em dash in "${w}"`);
      if (!w.trim()) problems.push("empty words");
    }
    if (teach.watch && teach.watch.length > WATCH) {
      problems.push(`watch line over ${WATCH}: "${teach.watch}"`);
    }
    if (!teach.moments.length) problems.push("no moments");
    for (const m of teach.moments) {
      if (m.text.length > CAPTION) {
        problems.push(`caption over ${CAPTION}: "${m.text}"`);
      }
      if (m.actor && !ids.has(m.actor)) problems.push(`no actor ${m.actor}`);
      if (m.at < 0 || m.at > longest) problems.push(`moment at ${m.at}`);
    }
    for (const g of teach.guides ?? []) {
      if (g.from >= g.to || g.from < 0 || g.to > longest) {
        problems.push(`guide ${g.kind} ${g.from}-${g.to}`);
      }
      if (g.kind === "gap") {
        for (const id of [g.behind, g.ahead]) {
          if (!ids.has(id)) problems.push(`gap names no actor ${id}`);
        }
      } else if (g.text.length > CAPTION) {
        problems.push(`guide words over ${CAPTION}: "${g.text}"`);
      }
    }
    // A hazard scene teaches its clue: a moment by the end of the window.
    if (scene.hazard && !teach.moments.some((m) => m.at <= scene.hazard!.to)) {
      problems.push(`no moment by the window's end (${scene.hazard.to} s)`);
    }
    expect(problems).toEqual([]);
  });
});
