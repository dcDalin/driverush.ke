/**
 * `/api/me/theory-progress`: a learner's theory lessons as the database
 * counts them (Gonasi's lesson progress). Signed out it answers an empty
 * list, never an error or a redirect (a fetcher would carry either to the
 * page); a learner who has not begun gets none; one who answered blocks
 * reads their lesson's weight and share, and never another's. Fresh
 * accounts only.
 */
import { describe, expect, it } from "vitest";

import { LESSON_BLOCKS } from "~/lib/lesson/lesson-blocks.gen";
import { loader } from "~/routes/api/me.theory-progress";

import { signInWithPassword } from "../db/helpers";
import {
  getRequest,
  makeAccount,
  routeArgs,
  run,
  signInCookies,
} from "./harness";

const load = (cookie?: string) =>
  run(() =>
    loader(
      routeArgs({
        request: getRequest("/api/me/theory-progress", cookie),
        params: {},
      }) as never,
    ),
  );

async function answerTwoBlocks(email: string) {
  const db = await signInWithPassword(email);
  // The blocks' words' hashes, as the phone has them.
  const two = (LESSON_BLOCKS["stop-or-give-way"] ?? []).slice(0, 2);
  const now = Date.now();
  const { error } = await db.rpc("record_learner_events", {
    p_sent_at: new Date(now).toISOString(),
    p_events: two.map((b, i) => ({
      id: crypto.randomUUID(),
      kind: "block_answered",
      at: now - (2 - i) * 1000,
      level: "stop-or-give-way",
      payload: {
        block: b.id,
        hash: b.hash,
        score: 100,
        tries: 1,
        revealed: false,
        seconds: 10,
        skills: [],
      },
    })),
  });
  if (error) throw error;
  return two.reduce((sum, b) => sum + b.weight, 0);
}

describe("/api/me/theory-progress", () => {
  it("answers a signed-out caller with an empty list", async () => {
    const out = await load();
    expect(out.status).toBe(200);
    expect(out.data).toEqual({ lessons: [] });
  });

  it("has nothing for a learner who has not begun theory", async () => {
    const me = await makeAccount("theory-none");
    const out = await load(await signInCookies(me.email));
    expect(out.status).toBe(200);
    expect(out.data.lessons).toEqual([]);
  });

  it("gives a learner their lessons, by the weight of the blocks answered", async () => {
    const me = await makeAccount("theory-two");
    const weight = await answerTwoBlocks(me.email);
    const out = await load(await signInCookies(me.email));
    const lesson = out.data.lessons.find(
      (l: { lessonId: string }) => l.lessonId === "stop-or-give-way",
    );
    expect(lesson).toMatchObject({
      chapterId: "reading-the-road",
      weightDone: weight,
      done: false,
    });
    expect(lesson.percent).toBe(
      Math.min(99, Math.floor((weight * 100) / lesson.weightTotal)),
    );

    // Another learner reads none of it.
    const other = await makeAccount("theory-other");
    const theirs = await load(await signInCookies(other.email));
    expect(theirs.data.lessons).toEqual([]);
  });
});
