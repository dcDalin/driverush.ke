/**
 * The board's course picture: the 3D still of the table, one for everyone
 * and the same on every environment (owner, 2026-12-05), at both sizes.
 * The signs and theory are 3D stills too.
 */
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { BOARD_STILL, BOARD_STILL_2X } from "~/lib/board/poster";
import { STILLS } from "~/lib/stills";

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
    for (const still of Object.values(STILLS)) {
      expect(still.blur.length).toBeLessThan(1200);
    }
  });

  it("shows the signs as the trainer's 3D signs, with their blur", () => {
    const html = renderToString(<CourseCover course="signs" />);
    expect(html).toContain(`src="${attr(STILLS.signs.src)}"`);
    expect(html).toContain(`${attr(STILLS.signs.src2x)} 2400w`);
    expect(html).toContain("data:image/png;base64,");
    expect(html).not.toContain("<svg");
  });

  it("shows theory as a lesson's own 3D street scene", () => {
    const html = renderToString(<CourseCover course="theory" />);
    expect(html).toContain(`src="${attr(STILLS.theory.src)}"`);
    expect(html).not.toContain("<svg");
  });
});
