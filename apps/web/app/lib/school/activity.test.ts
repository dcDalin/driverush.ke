import { describe, expect, it } from "vitest";

import {
  ACTIVITY_FILTERS,
  actorWords,
  type EventForWords,
  eventWords,
  expectedActivity,
  joinedWords,
} from "./activity";

const base: EventForWords = {
  action: "student_invited",
  actor_role: "admin",
  actor_name: "Jane",
  branch_name: "Westlands",
  student_email: "amina@x.test",
  member_name: null,
  detail: {},
};

describe("actorWords", () => {
  it("names the school's own people", () => {
    expect(actorWords(base)).toBe("Jane");
  });
  it("says DriveRush for staff, never a staff member's name", () => {
    expect(actorWords({ actor_role: "staff", actor_name: "Kim" })).toBe(
      "DriveRush",
    );
  });
  it("falls back to the role", () => {
    expect(actorWords({ actor_role: "learner", actor_name: null })).toBe(
      "The learner",
    );
  });
});

describe("eventWords", () => {
  it("says who was added where, and when with a class", () => {
    expect(eventWords(base)).toBe("added amina@x.test to Westlands");
    expect(eventWords({ ...base, detail: { bulk: "b1" } })).toBe(
      "added amina@x.test to Westlands (with a class)",
    );
  });

  it("names both branches of a move", () => {
    const names = new Map([
      ["b-west", "Westlands"],
      ["b-cbd", "Nairobi CBD"],
    ]);
    expect(
      eventWords(
        {
          ...base,
          action: "student_moved",
          branch_name: "Nairobi CBD",
          detail: { from_branch_id: "b-west", to_branch_id: "b-cbd" },
        },
        (id) => names.get(id),
      ),
    ).toBe("moved amina@x.test from Westlands to Nairobi CBD");
  });

  it("tells a self-joined learner from an invited one", () => {
    const joined = { ...base, action: "learner_joined" as const };
    expect(eventWords({ ...joined, detail: { source: "school_code" } })).toBe(
      "amina@x.test joined on their own and paid in Westlands",
    );
    expect(eventWords({ ...joined, detail: { source: "invite" } })).toBe(
      "amina@x.test paid and joined in Westlands",
    );
  });

  it("says a self-enrolment fee, and a self-joined learner enrolled", () => {
    expect(
      eventWords({
        ...base,
        action: "learner_joined",
        detail: { source: "school_code", self_enrol_fee_kes: 200 },
      }),
    ).toBe(
      "amina@x.test joined on their own and paid in Westlands (plus a KES 200 self-enrolment fee to DriveRush)",
    );
    expect(eventWords({ ...base, action: "student_enrolled" })).toBe(
      "enrolled amina@x.test as the school's own student",
    );
  });

  it("writes the price in shillings", () => {
    expect(
      eventWords({
        ...base,
        action: "price_changed",
        detail: { price_kes: 1500 },
      }),
    ).toBe("set the pass price to KES 1,500");
  });

  it("says a branch closed", () => {
    expect(
      eventWords({
        ...base,
        action: "branch_updated",
        detail: { is_active: false },
      }),
    ).toBe("closed Westlands");
  });

  it("has words for every action the database can write", () => {
    const actions: EventForWords["action"][] = [
      "student_invited",
      "invite_resent",
      "invite_withdrawn",
      "student_moved",
      "student_released",
      "student_enrolled",
      "learner_joined",
      "pass_renewed",
      "learner_left",
      "learner_rejoined",
      "admin_invited",
      "admin_invite_withdrawn",
      "admin_joined",
      "admin_declined",
      "admin_branches_changed",
      "admin_removed",
      "admin_left",
      "owner_changed",
      "branch_created",
      "branch_updated",
      "profile_updated",
      "logo_changed",
      "price_changed",
      "bank_sent",
      "bank_reviewed",
      "livery_published",
      "school_status_changed",
      "deal_set",
      "deal_acknowledged",
      "live_set",
      "bank_change_allowed",
    ];
    for (const action of actions) {
      expect(eventWords({ ...base, action }).length).toBeGreaterThan(5);
    }
  });

  it("says live classes on, with their points, and off", () => {
    expect(
      eventWords({
        ...base,
        action: "live_set",
        detail: { on: true, live_percent: 10 },
      }),
    ).toBe("switched live classes on (10% more of each pass)");
    expect(
      eventWords({ ...base, action: "live_set", detail: { on: false } }),
    ).toBe("switched live classes off");
  });

  it("offers only real actions in the filter", () => {
    expect(ACTIVITY_FILTERS[0]?.value).toBe("all");
    expect(new Set(ACTIVITY_FILTERS.map((f) => f.value)).size).toBe(
      ACTIVITY_FILTERS.length,
    );
  });
});

describe("joinedWords", () => {
  it("says how a learner came", () => {
    expect(joinedWords("school_code", null)).toBe(
      "Joined by themselves on DriveRush",
    );
    expect(joinedWords("school_code", null, "Jane")).toBe(
      "Joined by themselves, then enrolled by Jane",
    );
    expect(joinedWords("invite", "Jane")).toBe("Invited by Jane");
    expect(joinedWords("bulk", "Jane")).toBe("Invited with a class by Jane");
    expect(joinedWords("invite", null)).toBe("Invited");
  });
});

describe("how many events the trail's first page holds, at least", () => {
  const p = { what: null, branch: null, who: null, page: 1 };
  const students = [
    { status: "pending", selfJoined: false },
    { status: "active", selfJoined: false },
    { status: "ended", selfJoined: true },
  ];
  it("counts an invite and a join for each student", () => {
    expect(expectedActivity(students, p, 25)).toBe(4);
  });
  it("stops at a page", () => {
    const many = Array.from({ length: 30 }, () => students[1]!);
    expect(expectedActivity(many, p, 25)).toBe(25);
  });
  it("cannot tell for a filter or a later page", () => {
    expect(
      expectedActivity(students, { ...p, what: "student_moved" }, 25),
    ).toBeNull();
    expect(expectedActivity(students, { ...p, page: 2 }, 25)).toBeNull();
  });
});
