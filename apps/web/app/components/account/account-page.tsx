/**
 * The frame of the learner's own pages (`/pass`, `/pass/done`,
 * `/account/*`), Brilliant's clean way (owner, 2026-12-03): the site's bar,
 * then a `PageHero` and one calm column. `AccountSignIn` is what a guest
 * sees there: the page's headline and one "Sign in" pill.
 */
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";
import { Link } from "react-router";

import { PageHero } from "~/components/page/page-hero";
import { useSignInHref } from "~/lib/auth/use-sign-in-href";

/** A resting card on these pages: soft corner, standing on the paper lip. */
export const ACCOUNT_CARD =
  "rounded-3xl border border-line bg-surface shadow-[0_3px_0_0_var(--color-paper-lip)]";

export function AccountPage({ children }: { children: React.ReactNode }) {
  return <main className="min-h-screen w-full pb-24 text-ink">{children}</main>;
}

/** The page's one column under its hero. */
export function AccountColumn({
  children,
  width = "narrow",
  className,
}: {
  children: React.ReactNode;
  /** `narrow` (max-w-xl) for a page of cards, `wide` (max-w-2xl) for a list. */
  width?: "narrow" | "wide";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mx-auto flex w-full flex-col gap-5 px-5 sm:px-9",
        width === "narrow" ? "max-w-xl" : "max-w-2xl",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** A guest on a page about one person: the headline and "Sign in". */
export function AccountSignIn({
  title,
  body,
}: {
  title: React.ReactNode;
  body: string;
}) {
  const signIn = useSignInHref();
  return (
    <PageHero
      size="md"
      title={title}
      lede={body}
      actions={
        <Button asChild variant="rush" size="lg" className="rounded-full">
          <Link to={signIn}>Sign in</Link>
        </Button>
      }
    />
  );
}
