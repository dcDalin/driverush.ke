import { describe, expect, it, vi } from "vitest";

import { boardCardPath, posterPath, posterSchool, rootSchools } from "./poster";
import { primeCatalog, type Sponsor } from "./school-catalog";

const DAY = 86_400_000;

const school = (id: string, extra: Partial<Sponsor> = {}): Sponsor => ({
  id,
  school: id,
  colors: { paint: "#000000", ink: "#000000" },
  logo: { full: "", mono: "" },
  thumbs: {},
  stills: {
    poster: `https://cdn.test/${id}.jpg`,
    og: `https://cdn.test/${id}-og.jpg`,
  },
  live: true,
  ...extra,
});

describe("the board's poster", () => {
  const list = [school("a"), school("b"), school("c")];

  it("takes every sponsoring school with a still in turn, one a day", () => {
    const start = Date.UTC(2026, 10, 24);
    const week = Array.from(
      { length: list.length },
      (_, i) => posterSchool(start + i * DAY, list)?.id,
    );
    expect(new Set(week).size).toBe(list.length);
  });

  it("keeps one school for the whole UTC day", () => {
    const start = Date.UTC(2026, 10, 24);
    expect(posterSchool(start, list)).toBe(posterSchool(start + DAY - 1, list));
    expect(posterSchool(start, list)).not.toBe(posterSchool(start + DAY, list));
  });

  it("leaves out schools that are not sponsoring or have no still", () => {
    const some = [
      school("a", { live: false }),
      school("b", { stills: {} }),
      school("c"),
    ];
    for (let day = 0; day < 4; day++) {
      expect(posterSchool(day * DAY, some)?.id).toBe("c");
    }
  });

  it("falls back to the plain card with no school", () => {
    expect(posterSchool(0, [])).toBeNull();
    expect(posterPath(null)).toBe("/og/board.jpg");
    expect(posterPath(null, 2400)).toBe("/og/board.jpg");
    expect(boardCardPath(null)).toBe("/og/board.jpg");
  });

  it("uses the school's still, and the 1200 one where no 2400 exists", () => {
    const a = school("a");
    expect(posterPath(a)).toBe("https://cdn.test/a.jpg");
    expect(posterPath(a, 2400)).toBe("https://cdn.test/a.jpg");
    expect(boardCardPath(a)).toBe("https://cdn.test/a-og.jpg");
  });
});

describe("the board's card in a page's head", () => {
  const list = [school("a"), school("b"), school("c")];
  const built = Date.UTC(2026, 11, 3);

  it("reads the schools and their day from the root's data", () => {
    const loaded = rootSchools([
      { id: "root", loaderData: { schools: list, schoolsAt: built } },
      { id: "routes/model-town-board", loaderData: {} },
    ]);
    expect(loaded?.schools).toBe(list);
    expect(loaded?.at).toBe(built);
  });

  it("picks the same school on the server and in the browser, any day after", () => {
    const loaded = rootSchools([
      { id: "root", loaderData: { schools: list, schoolsAt: built } },
    ])!;
    const server = posterSchool(loaded.at, loaded.schools);
    // Opened two days later, before the browser has filled its catalog.
    const browser = posterSchool(loaded.at, loaded.schools);
    expect(browser?.id).toBe(server?.id);
    expect(posterSchool(built + 2 * DAY, [])).toBeNull();
  });

  it("is nothing without the root's schools", () => {
    expect(rootSchools([{ id: "root", loaderData: {} }])).toBeUndefined();
    expect(rootSchools([])).toBeUndefined();
  });
});

describe("the board's school in a page's body", () => {
  it("is the school of the day the data was loaded, not today's", () => {
    const list = [school("a"), school("b"), school("c")];
    const built = Date.UTC(2026, 11, 3, 12);
    primeCatalog(list, { at: built });
    const onServer = posterSchool()?.id;
    // The prerendered page woken in a browser two days later.
    vi.useFakeTimers({ now: built + 2 * DAY });
    try {
      expect(posterSchool()?.id).toBe(onServer);
      expect(posterSchool(Date.now(), list)?.id).not.toBe(onServer);
    } finally {
      vi.useRealTimers();
      primeCatalog([]);
    }
  });
});
