import { Badge } from "@workspace/ui/components/ui/badge";
import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";
import { Link } from "react-router";

import { AccountMenu } from "./account-menu";

/** The DR mark, the main site's own file (`public/logo.svg`). */
export function LiveMark({ className }: { className?: string }) {
  return (
    <Link
      to="/"
      className={cn("flex items-center gap-2", className)}
      aria-label="DriveRush Live, my classes"
    >
      <img
        src="/logo.svg"
        alt=""
        width={48}
        height={32}
        className="h-8 w-12 dark:hidden"
      />
      <img
        src="/logo-dark.svg"
        alt=""
        width={48}
        height={32}
        className="hidden h-8 w-12 dark:block"
      />
      <Badge variant="rush">Live</Badge>
    </Link>
  );
}

/** The top bar of the list pages: the mark, what the page adds, the account. */
export function LiveHeader({ children }: { children?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-20 border-b border-line-soft bg-paper/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-5xl items-center gap-3 px-4">
        <LiveMark />
        <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
          {children}
        </div>
        <AccountMenu />
      </div>
    </header>
  );
}
