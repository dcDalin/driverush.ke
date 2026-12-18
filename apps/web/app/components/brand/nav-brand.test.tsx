/**
 * The top bar's brand slot as drawn (product team, 2026-12-05): the
 * DriveRush logo, the school's logo (its name when the catalog has no
 * logo), or the pass switcher showing the pass in use.
 */
import { renderToString } from "react-dom/server";
import { createRoutesStub } from "react-router";
import { describe, expect, it } from "vitest";

import type { Track } from "~/database/types";
import type { Sponsor } from "~/lib/board/school-catalog";
import { navBrand } from "~/lib/nav-brand";

import { NavBrandView } from "./nav-brand";

function track(over: Partial<Track>): Track {
  return {
    track_id: "own",
    school_id: null,
    school_name: null,
    school_slug: null,
    branch_name: null,
    pass_ends_at: null,
    running: false,
    writable: true,
    chosen: false,
    enrolled: false,
    ...over,
  };
}

const ENDS = "2027-02-01T00:00:00Z";
const heltz = (over: Partial<Track> = {}) =>
  track({
    track_id: "heltz",
    school_id: "s-heltz",
    school_name: "Heltz Driving Academy",
    school_slug: "heltz",
    running: true,
    pass_ends_at: ENDS,
    ...over,
  });

const HELTZ_LOGO = "https://media.test/heltz/logo.png";
const schools = [
  {
    id: "heltz",
    school: "Heltz Driving Academy",
    logo: { full: HELTZ_LOGO, mono: HELTZ_LOGO },
  } as Sponsor,
];

function draw(tracks: Track[], list: readonly Sponsor[] = schools) {
  const Stub = createRoutesStub([
    {
      path: "/",
      Component: () => (
        <NavBrandView brand={navBrand(tracks)} schools={list} home="/home" />
      ),
    },
  ]);
  return renderToString(<Stub initialEntries={["/"]} />);
}

describe("the top bar's brand slot", () => {
  it("draws the DriveRush logo, going home, with no school pass running", () => {
    const html = draw([track({ chosen: true, running: true })]);
    expect(html).toContain('aria-label="DriveRush home"');
    expect(html).toContain('data-nav-brand="driverush"');
    expect(html).toContain('href="/home"');
    expect(html).not.toContain(HELTZ_LOGO);
  });

  it("draws the school's logo, going home, with one school pass running", () => {
    const html = draw([track({}), heltz({ chosen: true })]);
    expect(html).toContain('data-nav-brand="school"');
    expect(html).toContain('aria-label="Heltz Driving Academy home"');
    expect(html).toContain(`src="${HELTZ_LOGO}"`);
    expect(html).toContain('alt="Heltz Driving Academy"');
    expect(html).toContain('href="/home"');
    expect(html).not.toContain("DriveRush home");
  });

  it("writes the school's name when the catalog has no logo for it", () => {
    const html = draw([track({}), heltz({ chosen: true })], []);
    expect(html).toContain('data-nav-brand="school"');
    expect(html).toContain(">Heltz Driving Academy</span>");
    expect(html).not.toContain("<img");
  });

  it("draws the switcher, showing the pass in use, with two passes running", () => {
    const html = draw([
      track({ running: true, pass_ends_at: ENDS }),
      heltz({ chosen: true }),
    ]);
    expect(html).toContain('data-nav-brand="switcher"');
    expect(html).toContain(
      'aria-label="Your pass: Heltz Driving Academy. Choose a pass"',
    );
    expect(html).toContain(`src="${HELTZ_LOGO}"`);
    expect(html).toContain('aria-haspopup="menu"');
  });

  it("shows DriveRush's logo in the switcher while the own pass is in use", () => {
    const html = draw([
      track({ chosen: true, running: true, pass_ends_at: ENDS }),
      heltz(),
    ]);
    expect(html).toContain(
      'aria-label="Your pass: My own progress. Choose a pass"',
    );
    expect(html).not.toContain(HELTZ_LOGO);
  });
});
