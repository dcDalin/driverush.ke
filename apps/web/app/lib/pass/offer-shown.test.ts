import { beforeEach, describe, expect, it, vi } from "vitest";

const offerShown = vi.fn();
const emitEvent = vi.fn();
vi.mock("~/lib/analytics", () => ({ analytics: { offerShown } }));
vi.mock("~/lib/progress/events/emit", () => ({ emitEvent }));

const { noteOfferShown } = await import("./offer-shown");

describe("an offer shown", () => {
  beforeEach(() => {
    offerShown.mockClear();
    emitEvent.mockClear();
  });

  it("tells PostHog, and records a learner event for the Growth page", () => {
    noteOfferShown({ surface: "board_wall", signed_in: true, school: false });
    expect(offerShown).toHaveBeenCalledWith({
      surface: "board_wall",
      signed_in: true,
      school: false,
    });
    expect(emitEvent).toHaveBeenCalledWith("offer_shown", {
      payload: { surface: "board_wall", school: false },
    });
  });

  it("sends no school flag when there was none", () => {
    noteOfferShown({ surface: "streak", signed_in: false });
    expect(emitEvent).toHaveBeenCalledWith("offer_shown", {
      payload: { surface: "streak" },
    });
  });
});
