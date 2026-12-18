/**
 * The app's progress numbers and the database's are the same
 * (`PROGRESS_LIMITS` and `private.progress_limits()`), read from the schema
 * file so no database is needed.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { PROGRESS_LIMITS } from "./limits";

const SQL = readFileSync(
  join(process.cwd(), "../../supabase/schemas/_private/limits.sql"),
  "utf8",
);

function databaseLimits() {
  const body =
    /function private\.progress_limits\(\)[\s\S]*?\$\$\s*select ([^;]+);/.exec(
      SQL,
    )?.[1];
  if (!body) throw new Error("private.progress_limits() not found");
  const values = body.split(",").map((v) => v.trim());
  const days = (v: string | undefined) =>
    Number(/interval '(\d+) days'/.exec(v ?? "")?.[1]);
  return {
    eventBatch: Number(values[0]),
    eventBatchBytes: Number(values[1]),
    eventHourly: Number(values[2]),
    eventMaxAgeDays: days(values[3]),
    eventKeepDays: days(values[4]),
    daySeconds: Number(values[5]),
    readyReadiness: Number(values[6]),
    mockPassClean: Number(values[7]),
    inactiveDays: Number(values[8]),
    stuckAttempts: Number(values[9]),
    stuckDays: Number(values[10]),
  };
}

describe("progress limits", () => {
  it("are the same in the app and the database", () => {
    expect(databaseLimits()).toEqual(PROGRESS_LIMITS);
  });
});
