/**
 * The authoring tools (`/tools/*`) are for making the site, not for
 * learners (owner, 2026-12-06): open in development, test and on staging,
 * a 404 in production. One check, asked by the tools' gate layout
 * (`routes/layouts/tools-gate.tsx`) on every document and data request, so
 * no tool can be reached in production whatever its own route does.
 */
import { data, type MiddlewareFunction } from "react-router";

import { getServerEnv } from "~/lib/env/env.server";
import type { AppEnv } from "~/lib/env/schema";

/** Whether the tools answer in this environment. */
export function toolsOpenIn(appEnv: AppEnv): boolean {
  return appEnv !== "production";
}

/** Answers 404 in production, before any tool's loader or action runs. */
export const toolsGateMiddleware: MiddlewareFunction<Response> = (
  _args,
  next,
) => {
  if (!toolsOpenIn(getServerEnv().APP_ENV)) {
    throw data(null, { status: 404 });
  }
  return next();
};
