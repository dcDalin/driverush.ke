/**
 * Around every `/tools` route: the authoring tools are open in development,
 * test and on staging, and answer 404 in production
 * (`lib/tools-gate.server.ts`). The loader is empty on purpose: it makes a
 * move into a tool from the browser ask the server too, so the middleware
 * runs on data requests as well as documents.
 */
import { Outlet } from "react-router";

import { toolsGateMiddleware } from "~/lib/tools-gate.server";

import type { Route } from "./+types/tools-gate";

export const middleware: Route.MiddlewareFunction[] = [toolsGateMiddleware];

export function loader(_: Route.LoaderArgs) {
  return null;
}

export default function ToolsGate() {
  return <Outlet />;
}
