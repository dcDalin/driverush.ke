import { describe, expect, it } from "vitest";

import { pathOf } from "./auth";
import { initials } from "./names";
import {
  chatText,
  giveWheel,
  lowerAll,
  samplePeople,
  toggleHand,
} from "./room";

describe("the room's state", () => {
  it("raises, lowers and lowers every hand", () => {
    const people = samplePeople();
    const first = people[0]!;
    expect(toggleHand(people, first.id)[0]?.hand).toBe(!first.hand);
    expect(lowerAll(people).some((p) => p.hand)).toBe(false);
  });

  it("gives the wheel to one person and answers their ask", () => {
    const people = samplePeople();
    const asking = people.find((p) => p.asksToDrive)!;
    const next = giveWheel(people, asking.id);
    expect(next.driver).toBe(asking.id);
    expect(next.people.find((p) => p.id === asking.id)?.asksToDrive).toBe(
      false,
    );
  });

  it("keeps chat lines short and never empty", () => {
    expect(chatText("  hello   there ")).toBe("hello there");
    expect(chatText("   ")).toBeNull();
    expect(chatText("x".repeat(400))?.length).toBe(280);
  });
});

describe("names and addresses", () => {
  it("draws initials", () => {
    expect(initials("Wanjiru Kamau")).toBe("WK");
    expect(initials("amina")).toBe("A");
    expect(initials("  ")).toBe("?");
  });

  it("sends back the path and query only", () => {
    expect(pathOf(new URL("https://live.driverush.ke/c/abc?x=1#h"))).toBe(
      "/c/abc?x=1",
    );
  });
});
