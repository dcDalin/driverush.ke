import { describe, expect, it } from "vitest";

import { askStart, curly, isAsk, richPieces } from "./rich-text";

const show = (text: string, marks = false) =>
  richPieces(text, { marks })
    .map((p) => (p.kind === "text" ? p.text : `[${p.kind}:${p.text}]`))
    .join("");

describe("the lessons' emphasis", () => {
  it("sets what you must not do apart, the whole phrase", () => {
    expect(show("Tap every place you must not park.")).toBe(
      "Tap [stress:every] place you [no:must not] park.",
    );
    expect(show("You may not overtake here.")).toBe(
      "You [no:may not] overtake here.",
    );
    expect(show("Never cross it.")).toBe("[no:Never] cross it.");
    expect(show("Don't stop on the zebra.")).toBe(
      "[no:Don’t] stop on the zebra.",
    );
  });

  it("tells what happened plainly, and a situation without capitals", () => {
    expect(show("Its roar did not make you jump.")).toBe(
      "Its roar did not make you jump.",
    );
    const calm = richPieces("You have never seen it. Keep 4 seconds back.", {
      caps: false,
    });
    expect(calm.map((p) => p.kind)).toEqual(["text", "num", "text"]);
  });

  it("leaves names on signs alone", () => {
    expect(show("A Do Not Enter sign.")).toBe("A Do Not Enter sign.");
    expect(show("The No Entry sign.")).toBe("The No Entry sign.");
  });

  it("marks the words that limit, but not first aid or the first car", () => {
    expect(show("Only the left lane.")).toBe("[stress:Only] the left lane.");
    expect(show("What do you do first?")).toBe(
      "What do you do [stress:first]?",
    );
    expect(show("Give first aid.")).toBe("Give first aid.");
    expect(show("The first car stops.")).toBe("The first car stops.");
  });

  it("puts a number and its unit on one plate", () => {
    expect(show("Keep 4 seconds back at 80 km/h.")).toBe(
      "Keep [num:4 seconds] back at [num:80 km/h].",
    );
    expect(show("A pass costs KES 1,200.")).toBe(
      "A pass costs [num:KES 1,200].",
    );
    expect(show("Report it within 24 hours.")).toBe(
      "Report it within [num:24 hours].",
    );
    // A bare number is not a measure.
    expect(show("Lane 2 goes straight.")).toBe("Lane 2 goes straight.");
  });

  it("keeps it calm: three words in capitals at most", () => {
    const caps = richPieces("Never, not ever, must not, do not, never.").filter(
      (p) => p.kind === "no",
    );
    expect(caps).toHaveLength(3);
  });

  it("reads an author's ** marks in an attribute's text", () => {
    expect(show("The **yellow kerb** is kept clear.", true)).toBe(
      "The [mark:yellow kerb] is kept clear.",
    );
    expect(show("The **yellow kerb**.", false)).toBe("The **yellow kerb**.");
  });

  it("keeps every word (only the look changes)", () => {
    const text = "Tap every place you must not park within 10 m of it.";
    expect(
      richPieces(text)
        .map((p) => p.text)
        .join(""),
    ).toBe(text);
  });

  it("sets quotes as a printer does", () => {
    expect(curly(`He said "stop" and it's done.`)).toBe(
      "He said “stop” and it’s done.",
    );
  });
});

describe("a question's situation and its ask", () => {
  it("splits off the last sentence when it asks", () => {
    const text =
      "A street with a yellow kerb. You need to leave the car for ten minutes. Tap every place you must not park.";
    expect(text.slice(askStart(text))).toBe(
      "Tap every place you must not park.",
    );
    const q = "The lights are out. Who goes first?";
    expect(q.slice(askStart(q))).toBe("Who goes first?");
  });

  it("takes every asking sentence at the end into the ask", () => {
    const text =
      "You are beside a yellow kerb. Allowed, or not? Swipe each one.";
    expect(text.slice(askStart(text))).toBe("Allowed, or not? Swipe each one.");
  });

  it("leaves one sentence, or a last sentence that tells, whole", () => {
    expect(askStart("Which sign means stop?")).toBe(-1);
    expect(askStart("A bus is coming. It stops at the stage.")).toBe(-1);
  });

  it("knows an ask on its own", () => {
    expect(isAsk("Put the steps in order.")).toBe(true);
    expect(isAsk("The road is wet.")).toBe(false);
  });
});
