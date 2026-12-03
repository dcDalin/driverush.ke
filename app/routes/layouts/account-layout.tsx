/**
 * The pages about one person inside the site (the pass, their schools):
 * never kept by a cache (`privatePage`, run for every page under it, document
 * and data requests alike), and no footer (`handle`).
 */
import { Outlet } from "react-router";

import { privatePage } from "~/lib/auth/private-page.server";
import type { SiteHandle } from "~/lib/nav";

import type { Route } from "./+types/account-layout";

export const middleware: Route.MiddlewareFunction[] = [privatePage];

export const handle: SiteHandle = { footer: false };

export default function AccountLayout() {
  return <Outlet />;
}
