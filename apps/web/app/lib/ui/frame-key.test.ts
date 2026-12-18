import { describe, expect, it } from "vitest";

import { frameKey } from "./frame-key";

const root = { id: "root", pathname: "/" };

describe("what counts as a new page for the root's transition", () => {
  it("is one frame for every page of the site", () => {
    const site = { id: "routes/layouts/site-layout", pathname: "/" };
    expect(
      frameKey([root, site, { id: "routes/guides", pathname: "/guides" }]),
    ).toBe(frameKey([root, site, { id: "routes/home", pathname: "/" }]));
  });
  it("is one frame for a whole dashboard, and one per school", () => {
    const school = (id: string) => ({
      id: "school-layout",
      pathname: `/school/${id}`,
    });
    expect(frameKey([root, school("abc"), { id: "x", pathname: "/a" }])).toBe(
      frameKey([root, school("abc"), { id: "y", pathname: "/b" }]),
    );
    expect(frameKey([root, school("abc")])).not.toBe(
      frameKey([root, school("xyz")]),
    );
  });
  it("is the root alone when nothing matched", () => {
    expect(frameKey([root])).toBe("root");
  });
});
