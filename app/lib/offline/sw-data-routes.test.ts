import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

/**
 * The service worker (`public/sw.js`) is a plain script: its
 * `answersRoutes` block is read from the file and run here, so the test
 * checks the worker's own code, not a copy of it.
 */
function loadAnswersRoutes(): (asked: string, saved: string) => boolean {
  const sw = readFileSync(path.resolve("public/sw.js"), "utf8");
  const block = /\/\/ <data-routes>[^\n]*\n([\s\S]*?)\/\/ <\/data-routes>/.exec(
    sw,
  )?.[1];
  if (!block) throw new Error("no <data-routes> block in public/sw.js");
  return new Function(`${block}\nreturn answersRoutes;`)() as (
    asked: string,
    saved: string,
  ) => boolean;
}

const answersRoutes = loadAnswersRoutes();
const at = (query: string) => `https://driverush.ke/home.data${query}`;

describe("the service worker's offline answer for a page's data", () => {
  it("takes an answer that holds every route", () => {
    expect(answersRoutes(at("?_routes=signed-in-site"), at(""))).toBe(true);
    expect(answersRoutes(at(""), at(""))).toBe(true);
  });

  it("takes an answer for more routes than asked", () => {
    expect(
      answersRoutes(
        at("?_routes=routes/app-home"),
        at("?_routes=signed-in-site,routes/app-home"),
      ),
    ).toBe(true);
  });

  it("never an answer missing a route asked for", () => {
    // The `/home` break: the layout asked for, only the page's own saved.
    expect(
      answersRoutes(
        at("?_routes=signed-in-site,routes/app-home"),
        at("?_routes=routes/app-home"),
      ),
    ).toBe(false);
    expect(answersRoutes(at(""), at("?_routes=routes/app-home"))).toBe(false);
  });
});
