/**
 * `<TurnSign>`: the real sign in 3D in a lesson. On the server and before
 * it is in play it is the flat picture; in play it brings the 3D viewer
 * (its loader until the model arrives); done, the picture again, with a
 * way to turn it once more. Played for real on `/tools/blocks?only=TurnSign`.
 */
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { BLOCK_TYPES } from "~/lib/lesson/block-types";
import type { SavedLesson } from "~/lib/lesson/theory-store";
import { sign3DModelSrc, signPageBySlug } from "~/lib/road-sign-pages";

import {
  BlockContext,
  type BlockStatus,
  LessonContext,
  type LessonRuntime,
} from "../lesson-runtime";
import { TurnSign } from "./turn-sign";

function render(
  slug: string,
  {
    sound = true,
    status = "active",
    saved,
  }: { sound?: boolean; status?: BlockStatus; saved?: SavedLesson } = {},
) {
  const info = BLOCK_TYPES.TurnSign;
  const lesson: LessonRuntime = {
    blocks: [
      {
        id: "b",
        type: "TurnSign",
        scored: info.scored,
        weight: info.weight,
        hash: "h",
        skills: [],
      },
    ],
    active: status === "active" ? 0 : 1,
    saved,
    preview: false,
    sound,
    setFooter: () => {},
    complete: () => {},
    saveState: () => {},
  };
  return renderToString(
    <LessonContext value={lesson}>
      <BlockContext value={{ id: "b", index: 0, status }}>
        <TurnSign id="b" slug={slug}>
          Turn it round.
        </TurnSign>
      </BlockContext>
    </LessonContext>,
  );
}

describe("a sign to turn round in 3D", () => {
  it("finds the 3D trainer's model of a sign", () => {
    const stop = signPageBySlug("stop");
    expect(stop && sign3DModelSrc(stop)).toBe(
      "/assets/road-signs/models/R_1.glb",
    );
    const keepLeft = signPageBySlug("pass-to-the-left");
    expect(keepLeft && sign3DModelSrc(keepLeft)).toBeUndefined();
  });

  it("in play: the viewer's loader, the name, what it means, a way to hear it", () => {
    const html = render("stop");
    expect(html).toContain("Bringing the stop sign");
    expect(html).toContain("Turn it round.");
    expect(html).toContain(">Stop<");
    expect(html).toContain("Hear it");
  });

  it("with sound off, no button to hear it", () => {
    expect(render("stop", { sound: false })).not.toContain("Hear it");
  });

  it("done: the flat picture, and a way to turn it again", () => {
    const saved: SavedLesson = {
      startedAt: 0,
      blocks: { b: { score: 100, tries: 0, revealed: false, hash: "h" } },
    };
    const html = render("stop", { status: "done", saved });
    expect(html).not.toContain("Bringing the stop sign");
    expect(html).toContain("Turn it again");
  });
});
