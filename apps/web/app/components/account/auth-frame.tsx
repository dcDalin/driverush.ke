/**
 * The frame of every account page (sign in, sign up, the code, a new
 * password, /welcome): the logo, a serif title with its phrase in italic, a
 * line under it, then the form, centred on a quiet page (owner, 2026-12-03:
 * calm, like Brilliant's sign-in). Every field and button is xl.
 */
import { ControlSize } from "@workspace/ui/components/ui/control-size";
import { Separator } from "@workspace/ui/components/ui/separator";
import * as React from "react";
import { Link, useLocation } from "react-router";

import { Logo } from "~/components/brand/logo";

export function AuthFrame({
  title,
  lede,
  children,
  footer,
}: {
  title: React.ReactNode;
  lede?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  // Marked once the page is live (hydrated), with the path it was drawn
  // for, so a test types only into fields React owns, on the page the
  // address names: an address typed before that is lost, and between two
  // account pages (sign in, then "Create an account") the address changes
  // before the new page is drawn while the old one, Email and Password and
  // all, is still on screen.
  const { pathname } = useLocation();
  const [live, setLive] = React.useState(false);
  React.useEffect(() => setLive(true), []);
  return (
    <main
      data-live={live ? pathname : undefined}
      className="flex min-h-svh flex-col bg-paper px-6 py-10 text-ink sm:py-16"
    >
      <ControlSize size="xl">
        <div className="mx-auto my-auto flex w-full max-w-sm flex-col gap-5">
          <header className="flex flex-col items-center gap-4 text-center">
            <Link to="/" aria-label="DriveRush home">
              <Logo height={26} tight themed />
            </Link>
            <h1 className="m-0 font-headline text-[40px] leading-[1.05] font-normal tracking-tight text-balance [&_em]:text-rush [&_em]:italic">
              {title}
            </h1>
            {lede && (
              <p className="m-0 max-w-[32ch] text-[15.5px] leading-relaxed text-pretty text-ink-3">
                {lede}
              </p>
            )}
          </header>
          {children}
          {footer && (
            <div className="flex flex-wrap justify-center gap-x-6 gap-y-1">
              {footer}
            </div>
          )}
        </div>
      </ControlSize>
    </main>
  );
}

/** "or use your email", between Google and the form. */
export function AuthDivider({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 py-1 text-[13px] text-ink-3">
      <Separator className="flex-1" />
      {children}
      <Separator className="flex-1" />
    </div>
  );
}
