/**
 * A DriveRush staff session on the hosted project, for the publish scripts
 * (`npm run livery:publish`, `npm run promo:publish`) run with --hosted:
 * reads LIVERY_SUPABASE_URL and LIVERY_SUPABASE_PUBLISHABLE_KEY (both
 * public; .env.local), asks for the staff email (or reads
 * LIVERY_STAFF_EMAIL) and the password (typed, never stored), checks the
 * session holds a staff role, then asks for the slug typed back before it
 * returns.
 */
import { createInterface } from "node:readline/promises";

import { createClient } from "@supabase/supabase-js";

import type { Database } from "~/database/types";

const STAFF_ROLES = new Set(["driverush_su", "driverush_admin"]);

/** The `user_role` claim the access token hook gave this session. */
function roleOf(accessToken: string) {
  const payload = accessToken.split(".")[1] ?? "";
  try {
    return (
      JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
        user_role?: string;
      }
    ).user_role;
  } catch {
    return undefined;
  }
}

/** Reads a line without showing it (a password). */
function askHidden(question: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const input = process.stdin;
    let value = "";
    process.stdout.write(question);
    input.setRawMode(true);
    input.resume();
    input.setEncoding("utf8");
    const done = (error?: Error) => {
      input.setRawMode(false);
      input.pause();
      input.off("data", onData);
      process.stdout.write("\n");
      if (error) reject(error);
      else resolve(value);
    };
    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === "\r" || ch === "\n") return done();
        if (ch === "\u0003") return done(new Error("Nothing changed."));
        if (ch === "\u007f" || ch === "\b") value = value.slice(0, -1);
        else value += ch;
      }
    };
    input.on("data", onData);
  });
}

/** Signs in to the hosted project as a staff member, after asking first. */
export async function hostedStaff(slug: string) {
  const url = process.env.LIVERY_SUPABASE_URL;
  const key = process.env.LIVERY_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new Error(
      "--hosted needs LIVERY_SUPABASE_URL and LIVERY_SUPABASE_PUBLISHABLE_KEY (in .env.local).",
    );
  }
  if (!process.stdin.isTTY) {
    throw new Error("--hosted asks for your password: run it in a terminal.");
  }
  const project = new URL(url).hostname.split(".")[0];
  const ask = async (question: string) => {
    const rl = createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    const answer = await rl.question(question);
    rl.close();
    return answer.trim();
  };
  const email =
    process.env.LIVERY_STAFF_EMAIL?.trim() ||
    (await ask("Your DriveRush staff email: "));
  const password = await askHidden("Password: ");

  const client = createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.signInWithPassword({
    email,
    password,
  });
  if (error || !data.session) {
    throw new Error(`Sign-in failed: ${error?.message ?? "no session"}`);
  }
  if (!STAFF_ROLES.has(roleOf(data.session.access_token) ?? "")) {
    throw new Error(`${email} is not DriveRush staff. Nothing changed.`);
  }
  const answer = await ask(
    `Publish to the HOSTED project ${project} as ${email}. Type the slug (${slug}) to go on: `,
  );
  if (answer !== slug) throw new Error("Nothing changed.");
  return client;
}
