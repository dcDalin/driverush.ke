/**
 * The local stack with the service role, for the specs to look at what a
 * step did (or, in `newLearner`, to make an account without an email). Its
 * address and key are read once from `supabase status`.
 */
import { execFileSync } from "node:child_process";

import { createClient } from "@supabase/supabase-js";

import type { Database } from "~/database/types";

let stack: { url: string; serviceKey: string } | null = null;

export function localStack() {
  if (stack) return stack;
  const out = execFileSync("npx", ["supabase", "status", "-o", "env"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
  const env = Object.fromEntries(
    out
      .split("\n")
      .map((line) => line.match(/^([A-Z_]+)="?(.*?)"?$/))
      .filter((m): m is RegExpMatchArray => m !== null)
      .map((m) => [m[1], m[2]]),
  );
  stack = { url: env.API_URL!, serviceKey: env.SERVICE_ROLE_KEY! };
  return stack;
}

export function serviceDb() {
  const { url, serviceKey } = localStack();
  return createClient<Database>(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
