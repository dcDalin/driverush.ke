/**
 * The board's course picture: the 3D still of the table, one for everyone
 * and the same on every environment (owner, 2026-12-05), at both sizes.
 * The other courses keep their drawings.
 */
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { BOARD_STILL, BOARD_STILL_2X } from "~/lib/board/poster";
import { BOARD_STILL_BLUR } from "~/lib/board/poster.gen";

import { CourseCover } from "./course-cover";

/** As React writes an address into an attribute. */
const attr = (value: string) => value.replaceAll("&", "&amp;");

describe("the courses' pictures", () => {
  it("shows the board as the site's own 3D still, sharp on a sharp screen", () => {
    const html = renderToString(<CourseCover course="board" view="banner" />);
    expect(html).toContain("<img");
    expect(html).not.toContain("<svg");
    expect(html).toContain(`src="${attr(BOARD_STILL)}"`);
    expect(html).toContain(`${attr(BOARD_STILL_2X)} 2400w`);
    expect(html).toContain("roundabout");
  });

  it("shows the still's blur from the first paint, small enough to inline", () => {
    const html = renderToString(<CourseCover course="board" />);
    expect(html).toContain("background-image:url(&quot;data:image/png;base64,");
    expect(BOARD_STILL_BLUR.length).toBeLessThan(1200);
  });

  it("keeps theory and the signs as drawings", () => {
    for (const course of ["theory", "signs"] as const) {
      expect(renderToString(<CourseCover course={course} />)).toMatch(/<svg/);
    }
  });
});
