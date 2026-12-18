/**
 * `npm run make-su -- you@example.com`: makes an account DriveRush's super
 * user on the live project, the one platform role nobody can grant from the
 * site (only a su grants roles). The account must exist and have confirmed
 * its email (sign up on driverush.ke first). Their next sign-in asks them
 * to set up an authenticator app (two-step sign-in), then the console
 * opens. Asks for a Supabase access token (or SUPABASE_ACCESS_TOKEN in the
 * shell); no database password. Safe to run twice.
 */
import { createClient } from "@supabase/supabase-js";

import { supabaseApi } from "./api";
import { value } from "./ask";
import { type ApiKeyRow, pickApiKeys, PROJECT } from "./project";

const email = process.argv
  .slice(2)
  .find((arg) => arg.includes("@"))
  ?.trim()
  .toLowerCase();
if (!email) {
  console.error("Give the account's email: npm run make-su -- you@example.com");
  process.exit(1);
}

const token = await value(
  "SUPABASE_ACCESS_TOKEN",
  "supabase.com, Account, Access Tokens",
  true,
);
const ref = PROJECT.supabaseRef;
const { secretKey } = pickApiKeys(
  await supabaseApi(token)<ApiKeyRow[]>(
    `/projects/${ref}/api-keys?reveal=true`,
  ),
);
const client = createClient(`https://${ref}.supabase.co`, secretKey, {
  auth: { persistSession: false },
});

let user: { id: string; email_confirmed_at?: string | null } | undefined;
for (let page = 1; !user; page++) {
  const { data, error } = await client.auth.admin.listUsers({
    page,
    perPage: 1000,
  });
  if (error) throw error;
  user = data.users.find((u) => u.email?.toLowerCase() === email);
  if (data.users.length < 1000) break;
}

if (!user) {
  console.error(`No account for ${email}: sign up on ${PROJECT.origin} first.`);
  process.exit(1);
}
if (!user.email_confirmed_at) {
  console.error(`${email} has not confirmed their email yet.`);
  process.exit(1);
}
const { error } = await client
  .from("user_roles")
  .upsert(
    { user_id: user.id, role: "driverush_su" },
    { onConflict: "user_id,role", ignoreDuplicates: true },
  );
if (error) {
  console.error(`Could not make ${email} su: ${error.message}`);
  process.exit(1);
}
console.log(
  `${email} is su. Sign out and in again: the site asks for an authenticator app, then the console opens.`,
);
