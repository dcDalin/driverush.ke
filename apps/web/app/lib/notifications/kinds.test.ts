import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { KINDS, kindsCatalog, notificationWords } from "./kinds";

const root = join(import.meta.dirname, "../../..");

describe("notification kinds", () => {
  it("match the committed catalogue (run npm run notifications:build)", () => {
    const committed = JSON.parse(
      readFileSync(
        join(root, "../../supabase/catalog/notification-kinds.json"),
        "utf8",
      ),
    ) as unknown;
    expect(committed).toEqual(kindsCatalog());
  });

  it("cover every kind the database sends", () => {
    const sql = readFileSync(
      join(root, "../../supabase/schemas/notifications/functions/notify.sql"),
      "utf8",
    );
    const body = sql.slice(
      sql.indexOf("create or replace function private.route_audit_event()"),
      sql.indexOf("create trigger school_audit_events_notify"),
    );
    const sent = new Set<string>();
    // The kind passed to private.notify(recipient, '<kind>', ...).
    for (const m of body.matchAll(/private\.notify\([^,]+,\s*'([a-z_]+)'/g))
      sent.add(m[1]!);
    // Kinds chosen in a case: then '<kind>' / else '<kind>'.
    for (const m of body.matchAll(/(?:then|else) '([a-z_]+)'/g))
      sent.add(m[1]!);
    // The team kinds named after their action (new.action::text).
    if (body.includes("new.action::text"))
      for (const k of ["admin_joined", "admin_declined", "admin_left"])
        sent.add(k);
    expect(sent.size).toBeGreaterThan(10);
    const known = new Set(KINDS.map((k) => k.key));
    for (const kind of sent) expect(known, kind).toContain(kind);
  });

  it("have unique keys", () => {
    expect(new Set(KINDS.map((k) => k.key)).size).toBe(KINDS.length);
  });

  it("read as plain words, with or without params, and never an em dash", () => {
    for (const kind of KINDS) {
      for (const params of [
        {},
        {
          school: "Heltz",
          student: "Amina",
          branch: "Westlands",
          actor: "Jane",
          admin: "Kim",
          count: 3,
          price: 1500,
          ends: "2026-12-31T00:00:00Z",
          role: "owner",
        },
      ]) {
        const words = notificationWords(kind.key, params);
        expect(words.title.length, kind.key).toBeGreaterThan(3);
        expect(`${words.title} ${words.body}`).not.toContain("—");
        expect(`${words.title} ${words.body}`).not.toMatch(
          /undefined|null|NaN/,
        );
      }
      expect(kind.label).not.toContain("—");
      expect(kind.description).not.toContain("—");
    }
  });

  it("say a class at once by its count, and price in shillings", () => {
    expect(
      notificationWords("student_invited", { actor: "Jane", count: 3 }).title,
    ).toBe("Jane added 3 students");
    expect(notificationWords("price_changed", { price: 1500 }).title).toBe(
      "The pass price is now KES 1,500",
    );
  });

  it("tell the school when a self-joined learner did not pick a branch", () => {
    const params = { student: "Amina", branch: "Nairobi CBD", fee: 200 };
    const picked = notificationWords("learner_self_joined", params).body;
    expect(picked).not.toMatch(/did not pick/);
    const assigned = notificationWords("learner_self_joined", {
      ...params,
      assigned: true,
    }).body;
    expect(assigned).toContain("paid at Nairobi CBD");
    expect(assigned).toMatch(/did not pick a branch.*move them/);
  });

  it("reads an unknown (retired) kind plainly", () => {
    expect(notificationWords("gone_kind", {}).title).toBe("Something changed");
  });
});
