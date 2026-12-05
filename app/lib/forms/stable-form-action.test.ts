import { describe, expect, it } from "vitest";

import { stableFormAction } from "./use-server-form";

describe("a form's own address", () => {
  it("comes out the same from the server's spelling and a link's", () => {
    // The server re-encodes the query; the browser keeps the link's own.
    const server = stableFormAction("/sign-in", "?next=%2Flearn");
    const browser = stableFormAction("/sign-in", "?next=/learn");
    expect(browser).toBe(server);
    expect(server).toBe("/sign-in?next=%2Flearn");
  });

  it("keeps every parameter, and spaces one way", () => {
    expect(stableFormAction("/welcome", "?next=/pass?invite=a b&x=1")).toBe(
      stableFormAction("/welcome", "?next=%2Fpass%3Finvite%3Da+b&x=1"),
    );
  });

  it("is the bare path without a query", () => {
    expect(stableFormAction("/sign-up", "")).toBe("/sign-up");
  });
});
