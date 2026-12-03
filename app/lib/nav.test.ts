import { describe, expect, it } from "vitest";

import { activeTab, siteTabs, tabBarHidden } from "./nav";

describe("which tab a page belongs to", () => {
  it.each([
    ["/", "home"],
    ["/model-town-board", "board"],
    ["/model-town-board/levels", "board"],
    ["/model-town-board/rules", "guides"],
    ["/road-signs", "signs"],
    ["/road-signs/pelican", "signs"],
    ["/road-signs/stop", "signs"],
    ["/road-signs/warning-signs", "guides"],
    ["/guides", "guides"],
    ["/ntsa-test/", "guides"],
    ["/blogs/some-post", "guides"],
    ["/learn", "learn"],
    ["/s", null],
  ])("%s is %s", (path, tab) => {
    expect(activeTab(path)).toBe(tab);
  });

  it("hides the bar in the game and the tools, and nowhere else", () => {
    expect(tabBarHidden("/model-town-board/play")).toBe(true);
    expect(tabBarHidden("/tools/sign-3d")).toBe(true);
    // The dashboards have their own menu; the list of schools does not.
    expect(tabBarHidden("/console/schools")).toBe(true);
    expect(tabBarHidden("/school/8a8d6f0e/students")).toBe(true);
    expect(tabBarHidden("/school")).toBe(false);
    // A theory lesson has its own bottom bar; the course page does not.
    expect(tabBarHidden("/theory/speed-and-space/stopping-distance")).toBe(
      true,
    );
    expect(tabBarHidden("/theory/review")).toBe(true);
    expect(tabBarHidden("/theory/mistakes")).toBe(true);
    expect(tabBarHidden("/theory")).toBe(false);
    expect(tabBarHidden("/model-town-board")).toBe(false);
    expect(tabBarHidden("/road-signs/pelican")).toBe(false);
  });
});

describe("the tabs with theory on", () => {
  it("are Home, Board, Signs, Theory, then the course map: the board first", () => {
    expect(siteTabs(true).map((t) => t.label)).toEqual([
      "Home",
      "Board",
      "Signs",
      "Theory",
      "Learn",
    ]);
    expect(siteTabs(false).at(-1)?.label).toBe("Learn");
    expect(siteTabs(false).map((t) => t.label)).toContain("Guides");
  });

  it("light Theory on the course and on reading pages, Guides otherwise", () => {
    expect(activeTab("/theory", true)).toBe("theory");
    expect(activeTab("/theory/speed-and-space/road-test", true)).toBe("theory");
    expect(activeTab("/guides", true)).toBe("theory");
    // A course's own guide belongs to that course.
    expect(activeTab("/model-town-board/roundabout", true)).toBe("board");
    expect(activeTab("/road-signs/warning-signs", true)).toBe("signs");
    expect(activeTab("/model-town-board", true)).toBe("board");
    expect(activeTab("/guides", false)).toBe("guides");
  });
});
