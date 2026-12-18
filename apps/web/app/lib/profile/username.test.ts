/**
 * The username and name rules in the app are the database's
 * (`supabase/schemas/_private/usernames.sql`): the reserved list is read
 * from the SQL and compared, the examples are the ones pgTAP checks
 * (`profiles.test.sql`), and every first part of an address in `routes.ts`
 * is reserved, since a profile lives at `/<username>`.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import routes from "~/routes";

import {
  fullNameProblem,
  maskUsername,
  RESERVED_USERNAMES,
  suggestUsername,
  USERNAME_RULE,
  usernameProblem,
} from "./username";

const SQL = readFileSync(
  join(process.cwd(), "../../supabase/schemas/_private/usernames.sql"),
  "utf8",
);

function sqlReserved(): string[] {
  const body = /array\[([\s\S]*?)\]::text\[\]/.exec(SQL)?.[1] ?? "";
  return [...body.matchAll(/'([a-z0-9_]+)'/g)].map((m) => m[1]!);
}

type RouteNode = { path?: string; children?: RouteNode[] };

/** The first part of every full address in the route tree. */
function firstParts(nodes: readonly RouteNode[], base = ""): string[] {
  return nodes.flatMap((node) => {
    const full = node.path ? `${base}/${node.path}` : base;
    const first = full.split("/").filter(Boolean)[0];
    return [
      ...(first && !first.startsWith(":") ? [first] : []),
      ...firstParts(node.children ?? [], full),
    ];
  });
}

describe("usernames", () => {
  it("reserve exactly what the database reserves", () => {
    expect([...RESERVED_USERNAMES].sort()).toEqual(sqlReserved().sort());
  });

  it("reserve every first part of an address a username could be", () => {
    const parts = new Set(firstParts(routes as unknown as RouteNode[]));
    const could = [...parts].filter(
      (p) => USERNAME_RULE.test(p) && /[a-z]/.test(p),
    );
    expect(could.filter((p) => !RESERVED_USERNAMES.includes(p))).toEqual([]);
  });

  it("follow the database's rule on its examples", () => {
    const answers = [
      "mark_k",
      "wanjiku2",
      "abc",
      "a_b",
      "a".repeat(20),
      "ab",
      "a".repeat(21),
      "mark-k",
      "mark k",
      "1234",
      "___",
      "m@rk",
      "",
      "theory",
      "admin",
      "driverush",
      "leaderboard",
    ].map((name) => {
      const problem = usernameProblem(name);
      if (!problem) return "ok";
      return /kept for DriveRush/.test(problem) ? "reserved" : "invalid";
    });
    expect(answers).toEqual([
      "ok",
      "ok",
      "ok",
      "ok",
      "ok",
      "invalid",
      "invalid",
      "invalid",
      "invalid",
      "invalid",
      "invalid",
      "invalid",
      "invalid",
      "reserved",
      "reserved",
      "reserved",
      "reserved",
    ]);
    // Written in any case: saved in lower case.
    expect(usernameProblem("Mark_K")).toBeNull();
  });

  it("mask as the database does", () => {
    expect(maskUsername("wanjiku")).toBe("w****");
    expect(maskUsername("mark_kamau_the_great")).toBe("m****");
  });

  it("are suggested from a name or an email, within the rule", () => {
    expect(suggestUsername("Mark Kamau")).toBe("mark_kamau");
    expect(suggestUsername("wanjiru.k@gmail.com")).toBe("wanjiru_k");
    expect(suggestUsername("0712")).toBe("driver_0712");
    expect(suggestUsername("theory")).toBe("");
  });
});

describe("names", () => {
  it("allow what the database allows and refuse what it refuses", () => {
    for (const name of [
      "Mark Kamau",
      "Jo",
      "Achieng Atieno Otieno",
      "Mary-Anne O'Brien",
    ])
      expect(fullNameProblem(name), name).toBeNull();
    for (const name of [
      "A",
      "ann@mail.com",
      "visit www.example",
      "Ann driverush.ke",
      "Call 0712 345 678",
      "12",
      "a".repeat(81),
    ])
      expect(fullNameProblem(name), name).not.toBeNull();
  });
});
