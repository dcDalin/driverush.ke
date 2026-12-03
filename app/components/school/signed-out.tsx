/**
 * Shown on the school pages and the console to someone not signed in (or
 * signed in as someone with no place there). Brilliant's calm way (owner,
 * 2026-12-03): a centred serif title, one line in `text-ink-3`, and at most
 * one pill to press. `Notice` is the frame, shared with `FrameError`.
 */
import type * as React from "react";

import { Button } from "~/components/ui/button";
import { useSignInSheet } from "~/lib/auth/sign-in-sheet-store";

export function Notice({
  title,
  body,
  action,
}: {
  title: React.ReactNode;
  body: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <section className="mx-auto flex max-w-lg flex-col items-center gap-4 py-16 text-center sm:py-24">
      <h1 className="m-0 font-headline text-[clamp(34px,5vw,46px)] leading-[1.05] font-normal tracking-tight text-balance text-ink">
        {title}
      </h1>
      <p className="m-0 text-[16.5px] leading-relaxed text-pretty text-ink-3">
        {body}
      </p>
      {action ? <div className="mt-4">{action}</div> : null}
    </section>
  );
}

export function NeedsSignIn({ title, body }: { title: string; body: string }) {
  const show = useSignInSheet((s) => s.show);
  return (
    <Notice
      title={title}
      body={body}
      action={
        <Button
          type="button"
          variant="rush"
          size="lg"
          className="rounded-full"
          onClick={() => show("account")}
        >
          Sign in
        </Button>
      }
    />
  );
}

export function NothingHere({ title, body }: { title: string; body: string }) {
  return <Notice title={title} body={body} />;
}
