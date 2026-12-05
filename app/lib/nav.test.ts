import { describe, expect, it } from "vitest";

import { activeTab, siteTabs } from "./nav";

describe("which tab a page belongs to", () => {
  it.each([
    ["/", "home"],
    ["/model-town-board", "board"],
    ["/model-town-board/levels", "board"],
    // A course's own guide belongs to that course.
    ["/model-town-board/rules", "board"],
    ["/model-town-board/roundabout", "board"],
    ["/road-signs", "signs"],
    ["/road-signs/pelican", "signs"],
    ["/road-signs/stop", "signs"],
    ["/road-signs/warning-signs", "signs"],
    // General reading pages belong to Theory.
    ["/theory", "theory"],
    ["/theory/speed-and-space/road-test", "theory"],
    ["/guides", "theory"],
    ["/ntsa-test/", "theory"],
    ["/blogs/some-post", "theory"],
    ["/learn", "learn"],
    ["/s", null],
  ])("%s is %s", (path, tab) => {
    expect(activeTab(path)).toBe(tab);
  });
});

describe("the tabs", () => {
  it("are Home, Board, Signs, Theory, then the course map: the board first", () => {
    expect(siteTabs().map((t) => t.label)).toEqual([
      "Home",
      "Board",
      "Signs",
      "Theory",
      "Learn",
    ]);
  });
});
