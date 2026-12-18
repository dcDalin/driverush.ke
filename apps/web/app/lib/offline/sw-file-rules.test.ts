import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

/**
 * The service worker (`public/sw.js`) is a plain script, not a module: its
 * `fileRule` block is read from the file and run here, so the test checks
 * the worker's own code, not a copy of it.
 */
function loadFileRule(): (url: URL) => string | null {
  const sw = readFileSync(path.resolve("public/sw.js"), "utf8");
  const block = /\/\/ <file-rules>[^\n]*\n([\s\S]*?)\/\/ <\/file-rules>/.exec(
    sw,
  )?.[1];
  if (!block) throw new Error("no <file-rules> block in public/sw.js");
  return new Function(`${block}\nreturn fileRule;`)() as (
    url: URL,
  ) => string | null;
}

const fileRule = loadFileRule();
const rule = (address: string) =>
  fileRule(new URL(address, "https://driverush.ke"));

describe("the service worker's file rules", () => {
  it("serves Vite's built files from the cache", () => {
    expect(rule("/assets/theory-lesson-BxQ3k9aZ.js")).toBe("cache-first");
    expect(rule("/assets/root-Dk2l_93a.css")).toBe("cache-first");
  });

  it("serves files named by their content from the cache, skies too", () => {
    expect(rule("/assets/lesson/world/sky-day.ee69e8dd97.hdr")).toBe(
      "cache-first",
    );
    expect(rule("/assets/lesson/world/person-man.0123456789.glb")).toBe(
      "cache-first",
    );
    expect(rule("/assets/lesson/world/tex-tar.abcdef0123.webp")).toBe(
      "cache-first",
    );
  });

  it("serves a file asked for with ?v= from the cache", () => {
    expect(rule("/assets/board/cars/saloon.glb?v=8")).toBe("cache-first");
    expect(rule("/og/board.png?v=3")).toBe("cache-first");
  });

  it("refreshes unversioned static files behind", () => {
    expect(rule("/assets/road-signs/models/P_1.glb")).toBe("refresh-behind");
    expect(rule("/assets/sounds/tap.mp3")).toBe("refresh-behind");
    expect(rule("/assets/board/room/signs-chart.webp")).toBe("refresh-behind");
    expect(rule("/manifest.webmanifest")).toBe("refresh-behind");
    // A hash-like part that is not 10 hex letters is no version.
    expect(rule("/assets/lesson/world/sky-day.notahash00.hdr")).toBe(
      "refresh-behind",
    );
  });

  it("knows the 3D formats: hdr, bin and ktx2", () => {
    expect(rule("/assets/sky.hdr")).toBe("refresh-behind");
    expect(rule("/assets/model.bin")).toBe("refresh-behind");
    expect(rule("/assets/texture.ktx2")).toBe("refresh-behind");
  });

  it("leaves pages, data and the routes alone", () => {
    expect(rule("/theory")).toBeNull();
    expect(rule("/theory/lesson-1.data")).toBeNull();
    expect(rule("/__manifest?paths=/theory&version=abc")).toBeNull();
    expect(rule("/api/board-schools")).toBeNull();
  });
});
