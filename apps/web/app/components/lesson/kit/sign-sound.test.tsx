/**
 * Signs that talk in a lesson: when a sign may say its name, and what the
 * three talking blocks show before a tap (sound on and off). Played for
 * real on `/tools/blocks?sound=1`.
 */
import type * as React from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { BLOCK_TYPES, type BlockName } from "~/lib/lesson/block-types";
import type { SavedLesson } from "~/lib/lesson/theory-store";

import {
  BlockContext,
  type BlockStatus,
  LessonContext,
  type LessonRuntime,
} from "../lesson-runtime";
import { ListenPick } from "./listen-pick";
import { NameIt } from "./name-it";
import { SignSprint } from "./sign-sprint";
import { useMayName, useMaySpeak } from "./sign-voice";
import { InAnswer } from "./term";

function inLesson(
  type: BlockName,
  child: React.ReactNode,
  {
    sound = true,
    status = "active",
    saved,
  }: { sound?: boolean; status?: BlockStatus; saved?: SavedLesson } = {},
) {
  const info = BLOCK_TYPES[type];
  const lesson: LessonRuntime = {
    blocks: [
      {
        id: "b",
        type,
        scored: info.scored,
        weight: info.weight,
        hash: "h",
        skills: [],
      },
    ],
    active: 0,
    saved,
    preview: false,
    sound,
    setFooter: () => {},
    complete: () => {},
    saveState: () => {},
  };
  return renderToString(
    <LessonContext value={lesson}>
      <BlockContext value={{ id: "b", index: 0, status }}>{child}</BlockContext>
    </LessonContext>,
  );
}

function Speaks() {
  return <span>{useMaySpeak() ? "speaks" : "quiet"}</span>;
}

describe("a sign saying its name", () => {
  it("speaks in a card, and outside a lesson", () => {
    expect(inLesson("Teach", <Speaks />)).toContain("speaks");
    expect(renderToString(<Speaks />)).toContain("speaks");
  });

  it("keeps quiet in a question until it is answered", () => {
    expect(inLesson("Choice", <Speaks />)).toContain("quiet");
    const answered: SavedLesson = {
      startedAt: 0,
      blocks: { b: { score: 100, tries: 1, revealed: false, hash: "h" } },
    };
    expect(inLesson("Choice", <Speaks />, { saved: answered })).toContain(
      "speaks",
    );
    expect(inLesson("Choice", <Speaks />, { status: "done" })).toContain(
      "speaks",
    );
  });

  it("never inside an answer, and never with the lesson's sound off", () => {
    expect(
      inLesson(
        "Teach",
        <InAnswer>
          <Speaks />
        </InAnswer>,
      ),
    ).toContain("quiet");
    expect(inLesson("Teach", <Speaks />, { sound: false })).toContain("quiet");
  });

  it("may still show its name with the sound off, under the same rule", () => {
    const Names = () => <span>{useMayName() ? "names" : "hidden"}</span>;
    expect(inLesson("Teach", <Names />, { sound: false })).toContain("names");
    expect(inLesson("Choice", <Names />, { sound: false })).toContain("hidden");
    expect(
      inLesson(
        "Teach",
        <InAnswer>
          <Names />
        </InAnswer>,
      ),
    ).toContain("hidden");
  });
});

describe("the talking blocks", () => {
  const listen = (
    <ListenPick id="b" sign="hospital" from="parking-place,bus-stop,taxi">
      Which sign did you hear?
    </ListenPick>
  );

  it("ListenPick plays the name, or writes it with the sound off", () => {
    const on = inLesson("ListenPick", listen);
    expect(on).toContain("Play the sign&#x27;s name");
    expect(on).not.toContain("Find the sign");
    expect(on.match(/data-answer="idle"/g)).toHaveLength(4);

    const off = inLesson("ListenPick", listen, { sound: false });
    expect(off).not.toContain("Play the sign&#x27;s name");
    expect(off).toContain("Find the sign");
    expect(off).toContain("Hospital");
  });

  it("NameIt shows the first sign face up, its name kept for the turn", () => {
    const html = inLesson(
      "NameIt",
      <NameIt id="b" signs="in,out,no-exit">
        Name each one.
      </NameIt>,
    );
    expect(html).toContain("1 of 3");
    expect(html).toContain("Turns in 3 seconds");
    expect(html).toContain("The sign to name");
  });

  it("SignSprint waits for Start, and says how long it runs", () => {
    const html = inLesson(
      "SignSprint",
      <SignSprint id="b" category="informatory" seconds="30" />,
    );
    expect(html).toContain("Sign sprint, 30 seconds");
    expect(html).toContain("Hear a name");
    expect(
      inLesson("SignSprint", <SignSprint id="b" category="informatory" />, {
        sound: false,
      }),
    ).toContain("Read a name");
  });
});
