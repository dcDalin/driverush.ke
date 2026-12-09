/**
 * Edge Function `payments` (owner, 2026-12-09): DriveRush's Paystack calls,
 * routed in handler.ts and wired in routes.ts. Settings are checked once
 * per worker (`PaymentsEnv`); a missing or wrong one answers every call
 * with a 500 and says which in the log.
 */
import { PaymentsEnv, readEnv } from "../_shared/deno/env.ts";
import { handle } from "./handler.ts";
import { buildRoutes } from "./routes.ts";

const settings = readEnv(PaymentsEnv, Deno.env.toObject());

// Made once per worker: the settings, then the clients.
const ready = settings.ok ? buildRoutes(settings.env) : null;
if (!settings.ok) {
  console.error(
    `[payments] settings missing or wrong: ${settings.problems.join(", ")}`,
  );
}

Deno.serve((request) => {
  if (!ready) return Response.json({ error: "settings" }, { status: 500 });
  return handle(request, ready);
});
