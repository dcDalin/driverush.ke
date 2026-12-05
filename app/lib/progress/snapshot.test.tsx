import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useCourseProgress } from "~/lib/use-course-progress";

import { SYNCED_USER_KEY } from "./keys";
import {
  type LearnerSnapshot,
  readsAccount,
  SnapshotProvider,
  useStoreString,
} from "./snapshot";

const board = JSON.stringify({
  state: { learned: ["lv:intro"], bestStars: { "lane-1": 3 } },
  version: 1,
});

const snap: LearnerSnapshot = {
  userId: "u1",
  from: "account",
  entitlement: null,
  tracks: [],
  stores: { board },
  theoryLessons: [],
  invites: [],
};

function Board() {
  const raw = useStoreString("board");
  const saved = useCourseProgress();
  return (
    <p>
      {raw === null ? "server-null" : `raw:${raw.length}`}|
      {saved ? Object.keys(saved.bestStars).join(",") : "none"}
    </p>
  );
}

/** A browser whose localStorage holds `items`. */
function phoneWith(items: Record<string, string>) {
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (k: string) => items[k] ?? null,
    },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the learner snapshot", () => {
  it("draws the account's progress on the server", () => {
    const html = renderToString(
      <SnapshotProvider value={snap}>
        <Board />
      </SnapshotProvider>,
    );
    expect(html).toContain(`raw:${board.length}`);
    expect(html).toContain("lane-1");
  });

  it("leaves pages without one as they were: null on the server", () => {
    expect(renderToString(<Board />)).toContain("server-null");
  });

  it("reads the account's copy until the phone holds this learner", () => {
    phoneWith({});
    expect(readsAccount(snap)).toBe(true);
    phoneWith({ [SYNCED_USER_KEY]: "someone-else" });
    expect(readsAccount(snap)).toBe(true);
  });

  it("lets the phone win once it holds this learner's progress", () => {
    phoneWith({ [SYNCED_USER_KEY]: "u1" });
    expect(readsAccount(snap)).toBe(false);
  });

  it("never reads the account for a snapshot built from the phone", () => {
    phoneWith({});
    expect(readsAccount({ ...snap, from: "phone" })).toBe(false);
    expect(readsAccount(null)).toBe(false);
  });
});
