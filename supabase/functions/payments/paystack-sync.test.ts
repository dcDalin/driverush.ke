import { assertEquals } from "@std/assert";

import {
  metadataFor,
  type SubaccountDetails,
  type SubaccountState,
} from "../_shared/paystack/client.ts";
import {
  detailsOf,
  digestOf,
  type ExpectedRow,
  RETIRE_GRACE_MS,
  type StateRecord,
  sweep,
  type SyncDeps,
  syncMarked,
  syncSchool,
} from "./paystack-sync.ts";

const SCHOOL = "8c1f2a34-5b6c-4d7e-8f90-a1b2c3d4e5f6";
const OTHER = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const NOW = Date.parse("2026-12-11T18:00:00Z");

const row = (
  code: string,
  role: "live" | "pending" | "retired",
  over: Partial<ExpectedRow> = {},
): ExpectedRow => ({
  code,
  school_id: SCHOOL,
  role,
  want_active: role !== "retired",
  percent: 35,
  business_name: "Heltz Driving School",
  contact_email: "owner@heltz.test",
  contact_name: "Wanjiku Owner",
  contact_phone: "+254700000000",
  school_code: "HELTZ",
  split_percent: null,
  active: true,
  is_verified: null,
  applied_hash: null,
  checked_at: null,
  made_at: "2026-12-01T00:00:00Z",
  ...over,
});

/** Paystack as a map of codes; the database as rows; every call written down. */
function world(
  rows: ExpectedRow[],
  held: Record<string, Partial<SubaccountState>>,
  over: { refuse?: string[]; marks?: string[]; listDown?: boolean } = {},
) {
  const calls: string[] = [];
  const recorded: StateRecord[] = [];
  const adopted: string[] = [];
  const cleared: string[] = [];
  const paystack: Record<string, SubaccountState> = Object.fromEntries(
    Object.entries(held).map(([code, s]) => [
      code,
      { subaccount_code: code, ...s } as SubaccountState,
    ]),
  );
  let table = rows;
  const deps: SyncDeps = {
    paystack: {
      fetch: (code) => {
        calls.push(`fetch ${code}`);
        const state = paystack[code];
        return state
          ? Promise.resolve(state)
          : Promise.reject(new Error("Subaccount not found"));
      },
      update: (code, details: SubaccountDetails) => {
        calls.push(`update ${code}`);
        if (over.refuse?.includes(code)) {
          return Promise.reject(new Error("Paystack is down"));
        }
        paystack[code] = {
          ...paystack[code],
          subaccount_code: code,
          percentage_charge: details.percent,
          active: details.active,
          business_name: details.businessName,
          metadata: metadataFor(details.metadata),
        } as SubaccountState;
        return Promise.resolve(paystack[code]);
      },
      list: () => {
        calls.push("list");
        return over.listDown
          ? Promise.reject(new Error("Paystack is down"))
          : Promise.resolve(Object.values(paystack));
      },
    },
    db: {
      expected: (schoolId) =>
        Promise.resolve(
          table.filter((r) => schoolId === null || r.school_id === schoolId),
        ),
      record: (state) => {
        recorded.push(state);
        return Promise.resolve();
      },
      adopt: (schoolId, code) => {
        adopted.push(code);
        table = [
          ...table,
          row(code, "retired", {
            school_id: schoolId,
            made_at: "2026-12-11T10:00:00Z",
          }),
        ];
        return Promise.resolve(true);
      },
      requested: () =>
        Promise.resolve(
          (over.marks ?? []).map((id) => ({
            school_id: id,
            requested_at: "2026-12-11T17:59:00Z",
          })),
        ),
      done: (schoolId) => {
        cleared.push(schoolId);
        return Promise.resolve();
      },
    },
    now: () => NOW,
    log: () => {},
  };
  return { deps, calls, recorded, adopted, cleared, paystack };
}

Deno.test("a school: the live bank to the deal, the old one off", async () => {
  const w = world([row("ACCT_live", "live"), row("ACCT_old", "retired")], {
    ACCT_live: { percentage_charge: 0, active: true, is_verified: true },
    ACCT_old: { percentage_charge: 0, active: true },
  });
  const tally = await syncSchool(w.deps, SCHOOL);
  assertEquals(tally, { checked: 2, fixed: 2, failed: 0, found: 0 });
  assertEquals(w.paystack["ACCT_live"]?.percentage_charge, 35);
  assertEquals(w.paystack["ACCT_old"]?.active, false);
  assertEquals(
    w.recorded.map((r) => [r.code, r.percent, r.active, r.fixed]),
    [
      ["ACCT_live", 35, true, ["split 0% to 35%"]],
      ["ACCT_old", 35, false, ["switched off"]],
    ],
  );
});

Deno.test("a school already in step: read, nothing sent", async () => {
  const live = row("ACCT_live", "live");
  const hash = await digestOf(detailsOf(live));
  const w = world([{ ...live, applied_hash: hash }], {
    ACCT_live: { percentage_charge: 35, active: true, is_verified: true },
  });
  const tally = await syncSchool(w.deps, SCHOOL);
  assertEquals(tally, { checked: 1, fixed: 0, failed: 0, found: 0 });
  assertEquals(w.calls, ["fetch ACCT_live"]);
  assertEquals(w.recorded[0]?.verified, true);
});

Deno.test("a changed name or contact is sent again", async () => {
  const live = row("ACCT_live", "live");
  const old = await digestOf(detailsOf({ ...live, business_name: "Heltz" }));
  const w = world([{ ...live, applied_hash: old }], {
    ACCT_live: { percentage_charge: 35, active: true },
  });
  await syncSchool(w.deps, SCHOOL);
  assertEquals(w.calls, ["fetch ACCT_live", "update ACCT_live"]);
  assertEquals(w.recorded[0]?.fixed, ["details"]);
  assertEquals(w.paystack["ACCT_live"]?.business_name, "Heltz Driving School");
});

Deno.test("background runs leave a subaccount just made alone", async () => {
  const young = row("ACCT_new", "retired", {
    made_at: new Date(NOW - RETIRE_GRACE_MS / 2).toISOString(),
  });
  const w = world([young], {
    ACCT_new: { percentage_charge: 35, active: true },
  });
  assertEquals((await syncSchool(w.deps, SCHOOL, { grace: true })).checked, 0);
  assertEquals(w.calls, []);
  // A change route knows better: no grace.
  await syncSchool(w.deps, SCHOOL);
  assertEquals(w.paystack["ACCT_new"]?.active, false);
});

Deno.test(
  "Paystack refusing: recorded as an error, counted, never thrown",
  async () => {
    const w = world(
      [row("ACCT_live", "live")],
      {
        ACCT_live: { percentage_charge: 0, active: true },
      },
      { refuse: ["ACCT_live"] },
    );
    const tally = await syncSchool(w.deps, SCHOOL);
    assertEquals(tally.failed, 1);
    assertEquals(w.recorded[0]?.error, "Paystack is down");
  },
);

Deno.test("made-up codes are recorded without Paystack", async () => {
  const w = world(
    [row("ACCT_demo_heltz", "live"), row("ACCT_local_x", "retired")],
    {},
  );
  await syncSchool(w.deps, SCHOOL);
  assertEquals(w.calls, []);
  assertEquals(
    w.recorded.map((r) => [r.code, r.active]),
    [
      ["ACCT_demo_heltz", true],
      ["ACCT_local_x", false],
    ],
  );
});

Deno.test(
  "marked schools: each put in step, the mark cleared unless it failed",
  async () => {
    const w = world(
      [row("ACCT_live", "live"), row("ACCT_b", "live", { school_id: OTHER })],
      {
        ACCT_live: { percentage_charge: 0, active: true },
        ACCT_b: { percentage_charge: 0, active: true },
      },
      { marks: [SCHOOL, OTHER], refuse: ["ACCT_b"] },
    );
    const tally = await syncMarked(w.deps);
    assertEquals([tally.schools, tally.fixed, tally.failed], [2, 1, 1]);
    assertEquals(w.cleared, [SCHOOL]);
  },
);

Deno.test(
  "the sweep: one list, ours found by our id, strangers never touched",
  async () => {
    const w = world(
      [row("ACCT_live", "live", { is_verified: true })],
      {
        ACCT_live: { percentage_charge: 0, active: 1 as unknown as boolean },
        ACCT_lost: {
          percentage_charge: 0,
          active: true,
          metadata: JSON.stringify({ school_id: SCHOOL }),
        },
        ACCT_someone: { percentage_charge: 10, active: true, metadata: null },
      },
      { marks: [SCHOOL] },
    );
    const tally = await sweep(w.deps);
    assertEquals(tally, { checked: 2, fixed: 2, failed: 0, found: 1 });
    assertEquals(w.adopted, ["ACCT_lost"]);
    assertEquals(w.paystack["ACCT_lost"]?.active, false);
    assertEquals(w.paystack["ACCT_someone"]?.percentage_charge, 10);
    assertEquals(
      w.calls.filter((c) => c.startsWith("fetch")),
      [],
    );
    assertEquals(w.cleared, [SCHOOL]);
  },
);

Deno.test(
  "the sweep: a bank in use not known verified is fetched",
  async () => {
    const w = world([row("ACCT_live", "live")], {
      ACCT_live: { percentage_charge: 35, active: true, is_verified: false },
    });
    // The list does not answer is_verified.
    const listed = { ...w.paystack["ACCT_live"] } as SubaccountState;
    delete listed.is_verified;
    w.deps.paystack.list = () => Promise.resolve([listed]);
    await sweep(w.deps);
    assertEquals(w.calls[0], "fetch ACCT_live");
    assertEquals(w.recorded[0]?.verified, false);
  },
);

Deno.test(
  "the sweep: Paystack's list down, each one fetched instead",
  async () => {
    const w = world(
      [row("ACCT_live", "live")],
      {
        ACCT_live: { percentage_charge: 35, active: true },
      },
      { listDown: true },
    );
    const tally = await sweep(w.deps);
    assertEquals(tally.found, 0);
    assertEquals(w.calls.slice(0, 2), ["list", "fetch ACCT_live"]);
  },
);
