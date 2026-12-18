/**
 * "Allow ad measurement?" (owner, 2026-12-06): a small bar above the
 * phone's tab bar (bottom corner on a computer), once per device, before
 * Meta's and TikTok's pixels may load (`~/lib/ad-pixels.ts`). No thanks
 * loads nothing. Not shown in test, nor on `/tools`, `/school`, `/console`.
 * Kenya's Data Protection Act asks for this consent; the privacy page says
 * what the pixels do.
 */
import { Button } from "@workspace/ui/components/ui/button";
import * as React from "react";
import { Link, useLocation } from "react-router";

import {
  pixelsAllowedHere,
  readAdConsent,
  setAdConsent,
} from "~/lib/ad-pixels";
import { clientEnv } from "~/lib/env/client";

export function AdConsentBar() {
  const { pathname } = useLocation();
  const allowedHere = pixelsAllowedHere(pathname, clientEnv().APP_ENV);
  // In the page from the first paint (owner, 2026-12-10: it was the sign-in
  // page's largest paint, drawn only once the page woke). A device that has
  // answered never sees it: the head script in `root.tsx` hides it before
  // the first paint (`html[data-ad-answered]`), then this closes it.
  const [answered, setAnswered] = React.useState(false);
  React.useEffect(() => {
    setAnswered(readAdConsent() !== null);
  }, [pathname]);
  const open = allowedHere && !answered;
  if (!open) return null;
  const choose = (choice: "yes" | "no") => {
    setAdConsent(choice);
    setAnswered(true);
  };
  return (
    <aside
      aria-label="Ad measurement"
      data-ad-consent
      className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+4.75rem)] z-50 mx-auto flex max-w-md flex-col gap-3 rounded-2xl border border-line bg-surface p-4 text-[14px] leading-snug text-ink-2 shadow-[0_3px_0_0_var(--color-paper-lip)] md:right-6 md:bottom-6 md:left-auto md:mx-0 [html[data-ad-answered]_&]:hidden"
    >
      <p className="m-0 text-pretty">
        <strong className="font-semibold text-ink">
          Allow ad measurement?
        </strong>{" "}
        It tells Meta and TikTok which of our ads brought you, nothing about
        your practice.{" "}
        <Link to="/privacy" className="underline underline-offset-4">
          Privacy
        </Link>
      </p>
      <div className="flex gap-2">
        <Button
          type="button"
          variant="rush"
          size="sm"
          className="flex-1 rounded-full"
          onClick={() => choose("yes")}
        >
          Allow
        </Button>
        <Button
          type="button"
          variant="paper"
          size="sm"
          className="flex-1 rounded-full"
          onClick={() => choose("no")}
        >
          No thanks
        </Button>
      </div>
    </aside>
  );
}
