/**
 * The board's course picture (owner, 2026-12-04): the 3D still of the table
 * in today's school's livery, at both sizes; the drawing only when no school
 * has a still. The other courses keep their drawings.
 */
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";

import { primeCatalog, type Sponsor } from "~/lib/board/school-catalog";

import { CourseCover } from "./course-cover";

const school = (id: string, stills: Sponsor["stills"]): Sponsor => ({
  id,
  school: id,
  colors: { paint: "#000000", ink: "#000000" },
  logo: { full: "", mono: "" },
  thumbs: {},
  stills,
  live: true,
});

afterEach(() => primeCatalog([]));

describe("the courses' pictures", () => {
  it("shows the board as today's school's 3D still, sharp on a sharp screen", () => {
    primeCatalog([
      school("heltz", {
        poster: "https://cdn.test/heltz.webp",
        poster2400: "https://cdn.test/heltz-2400.webp",
      }),
    ]);
    const html = renderToString(<CourseCover course="board" view="banner" />);
    expect(html).toContain("<img");
    expect(html).not.toContain("<svg");
    expect(html).toContain('src="https://cdn.test/heltz.webp"');
    expect(html).toContain("https://cdn.test/heltz-2400.webp 2400w");
    expect(html).toContain("roundabout");
  });

  it("draws the board when no school has a still", () => {
    primeCatalog([school("heltz", {})]);
    expect(renderToString(<CourseCover course="board" />)).toMatch(/<svg/);
  });

  it("keeps theory and the signs as drawings", () => {
    primeCatalog([school("heltz", { poster: "https://cdn.test/heltz.webp" })]);
    for (const course of ["theory", "signs"] as const) {
      const html = renderToString(<CourseCover course={course} />);
      expect(html).toMatch(/<svg/);
      expect(html).not.toContain("cdn.test");
    }
  });
});
