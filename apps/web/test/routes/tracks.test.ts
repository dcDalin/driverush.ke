/**
 * `/api/me/tracks`: a learner chooses which of their passes (tracks) the app
 * loads. Signed out is refused, a bad body is a 400, another learner's track
 * is refused, and their own choice is what `my_entitlement()` answers for.
 * Fresh accounts only.
 */
import { describe, expect, it } from "vitest";

import { action as tracksAction } from "~/routes/api/me.tracks";

import {
  payThroughSchool,
  schoolIdBySlug,
  seededBranchId,
  signInWithPassword,
  tracksOf,
} from "../db/helpers";
import { makeAccount, rawPost } from "../security/support";
import { routeArgs, run, signInCookies } from "./harness";

const choose = (fields: [string, string][], cookie?: string) =>
  run(() =>
    tracksAction(
      routeArgs({
        request: rawPost("/api/me/tracks", fields, cookie),
      }) as never,
    ),
  );

async function chosenTrack(email: string) {
  const db = await signInWithPassword(email);
  const { data, error } = await db.rpc("my_entitlement");
  if (error) throw error;
  return data[0]!.chosen_track_id;
}

describe("/api/me/tracks", () => {
  it("asks a signed-out caller to sign in", async () => {
    const out = await choose([
      ["intent", "choose"],
      ["trackId", crypto.randomUUID()],
    ]);
    expect(out.status).toBe(401);
  });

  it("answers 400 to a body that is not a choice", async () => {
    const me = await makeAccount("tracks-bad");
    const cookie = await signInCookies(me.email);
    for (const fields of [
      [["intent", "choose"]],
      [
        ["intent", "choose"],
        ["trackId", "not-an-id"],
      ],
      [
        ["intent", "delete"],
        ["trackId", crypto.randomUUID()],
      ],
      // A field sent twice is not one the app sent.
      [
        ["intent", "choose"],
        ["trackId", crypto.randomUUID()],
        ["trackId", crypto.randomUUID()],
      ],
    ] as [string, string][][]) {
      const out = await choose(fields, cookie);
      expect(out.status, JSON.stringify(fields)).toBe(400);
      expect(out.data.ok).toBe(false);
    }
  });

  it("refuses another learner's track and leaves both choices alone", async () => {
    const me = await makeAccount("tracks-me");
    const other = await makeAccount("tracks-other");
    const [theirs] = await tracksOf(other.id);
    const mine = await chosenTrack(me.email);
    const out = await choose(
      [
        ["intent", "choose"],
        ["trackId", theirs!.id],
      ],
      await signInCookies(me.email),
    );
    expect(out.data.ok).toBe(false);
    expect(await chosenTrack(me.email)).toBe(mine);
    expect(await chosenTrack(other.email)).toBe(theirs!.id);
  });

  it("loads the learner's own choice from then on", async () => {
    const me = await makeAccount("tracks-switch");
    const heltz = await schoolIdBySlug("heltz");
    await payThroughSchool(
      me.id,
      heltz,
      await seededBranchId("heltz", "Nairobi CBD"),
    );
    const tracks = await tracksOf(me.id);
    const own = tracks.find((t) => t.school_id === null)!;
    const school = tracks.find((t) => t.school_id === heltz)!;
    // Paying a school's pass chose its track.
    expect(await chosenTrack(me.email)).toBe(school.id);

    const cookie = await signInCookies(me.email);
    const out = await choose(
      [
        ["intent", "choose"],
        ["trackId", own.id],
      ],
      cookie,
    );
    expect(out.data).toEqual({ ok: true });
    expect(await chosenTrack(me.email)).toBe(own.id);

    const back = await choose(
      [
        ["intent", "choose"],
        ["trackId", school.id],
      ],
      cookie,
    );
    expect(back.data).toEqual({ ok: true });
    expect(await chosenTrack(me.email)).toBe(school.id);
  });
});
