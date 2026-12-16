/**
 * A school's cars (owner, 2026-12-16): its owner and admins see the livery
 * on the board now on "Your cars" (the frame's `fleet`), never a draft;
 * staff see every school's liveries, drafts too, on `/console/liveries`,
 * where a learner gets nothing.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { FleetLivery } from "~/lib/board/fleet";
import { loader as liveriesLoader } from "~/routes/console/liveries";
import { loader as schoolLoader } from "~/routes/layouts/school-layout";

import { serviceClient } from "../db/helpers";
import {
  consoleArgs,
  getRequest,
  routeArgs,
  run,
  signInCookies,
  streamedOf,
} from "./harness";

let schoolId = "";
const made: string[] = [];
let draftId = "";
let liveId = "";

/** A livery's school-media paths, in the school's own folder. */
function livery(status: "draft" | "live", label: string) {
  const path = (n: number) =>
    `${schoolId}/livery/${n.toString(16).padStart(16, "0")}.webp`;
  return {
    school_id: schoolId,
    status,
    label,
    base_color: "#f7f7f4",
    rail: { gold: "#f8c400", red: "#1550e0" },
    paint: { saloon: { hi: path(1), lo: path(2) } },
    top_board: {
      path: path(3),
      width: 1200,
      height: 400,
      metres: { width: 1.35, height: 0.45 },
      cut: 0.05,
      edge: "#5eb2ec",
    },
    banner: { hi: path(4), lo: path(5) },
    posters: { logo: path(6), lessons: path(7) },
    marks: { full: path(8), mono: path(9) },
    published_at: status === "live" ? new Date().toISOString() : null,
  };
}

beforeAll(async () => {
  const db = serviceClient();
  const heltz = await db
    .from("schools")
    .select("id")
    .eq("slug", "heltz")
    .single();
  schoolId = heltz.data!.id;
  const draft = await db
    .from("school_liveries")
    .insert(livery("draft", "Fleet test draft"))
    .select("id")
    .single();
  if (draft.error) throw draft.error;
  draftId = draft.data.id;
  made.push(draftId);
  // One live livery a school: the seed's, or one of ours.
  const live = await db
    .from("school_liveries")
    .select("id")
    .eq("school_id", schoolId)
    .eq("status", "live")
    .maybeSingle();
  if (live.data) {
    liveId = live.data.id;
  } else {
    const ours = await db
      .from("school_liveries")
      .insert(livery("live", "Fleet test live"))
      .select("id")
      .single();
    if (ours.error) throw ours.error;
    liveId = ours.data.id;
    made.push(liveId);
  }
});

afterAll(async () => {
  if (made.length) {
    await serviceClient().from("school_liveries").delete().in("id", made);
  }
});

async function fleetFor(email: string): Promise<FleetLivery[]> {
  const cookie = await signInCookies(email);
  const { data } = await run(() =>
    schoolLoader(
      routeArgs({
        request: getRequest(`/school/${schoolId}/cars`, cookie),
        params: { schoolId },
      }),
    ),
  );
  expect(data.state).toBe("ok");
  return streamedOf(data.fleet);
}

describe("your cars", () => {
  it("shows the owner and an admin the live livery, never a draft", async () => {
    for (const email of ["owner@heltz.test", "westlands.admin@heltz.test"]) {
      const fleet = await fleetFor(email);
      expect(fleet.map((l) => l.id)).toContain(liveId);
      expect(fleet.map((l) => l.id)).not.toContain(draftId);
      expect(fleet.every((l) => l.status === "live")).toBe(true);
    }
  });

  it("hands over every path as a public school-media URL", async () => {
    const fleet = await fleetFor("owner@heltz.test");
    const live = fleet.find((l) => l.id === liveId)!;
    const urls = [
      ...Object.values(live.cars).flatMap((p) => [p.hi, p.lo]),
      live.topBoard?.src,
      live.room?.banner.lo,
    ];
    for (const url of urls) {
      expect(url).toMatch(/\/storage\/v1\/object\/public\/school-media\//);
    }
  });
});

describe("console liveries", () => {
  const request = (search: string, cookie: string) =>
    consoleArgs({ request: getRequest(`/console/liveries${search}`, cookie) });

  it("lists every school's drafts for staff, searched by school", async () => {
    const cookie = await signInCookies("admin@driverush.test");
    const { data } = await run(async () =>
      liveriesLoader(await request("?q=heltz&status=draft&car=saloon", cookie)),
    );
    expect(data.car).toBe("saloon");
    const read = await streamedOf<{
      liveries: { school: { slug: string }; livery: FleetLivery }[];
    }>(data.list);
    const ours = read.liveries.find((l) => l.livery.id === draftId);
    expect(ours?.school.slug).toBe("heltz");
    expect(read.liveries.every((l) => l.livery.status === "draft")).toBe(true);
  });

  it("gives a learner nothing", async () => {
    const cookie = await signInCookies("amina@learner.test");
    const { data } = await run(async () =>
      liveriesLoader(await request("", cookie)),
    );
    expect(data).toMatchObject({ gated: true });
  });
});
