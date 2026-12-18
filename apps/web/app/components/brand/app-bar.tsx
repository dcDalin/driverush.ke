import { cn } from "@workspace/ui/lib/utils";
import { Slot } from "radix-ui";
import type * as React from "react";

import { Logo } from "./logo";

type AppBarProps = React.ComponentProps<"header"> & {
  /** Override the brand mark; defaults to the official DriveRush lockup. */
  brand?: React.ReactNode;
  /** Desktop nav slot — typically <AppBarLink>s. Hidden below `md`. */
  nav?: React.ReactNode;
  /** Right-side slot — primary action, mobile menu trigger, avatar, etc. */
  trailing?: React.ReactNode;
};

/**
 * Sticky top navigation: a floating rounded pill over the page (Brilliant's
 * clean bar, owner 2026-12-03). Brand, nav and trailing actions sit in it. The `nav` slot is desktop-only; pass a
 * mobile menu trigger through `trailing` for small screens.
 *
 * Override `position` via `className` (e.g. `static`) when embedding in a
 * showcase rather than at the top of a page.
 *
 * No light/dark switch here (owner, 2026-12-03): it lives in the footer and
 * the account menu (`ThemeSwitch`). Buttons in `trailing` are `h-10`
 * `rounded-full`, so they sit evenly inside the pill's 8px edge.
 */
function AppBar({ className, brand, nav, trailing, ...props }: AppBarProps) {
  return (
    <header
      data-slot="app-bar"
      className={cn(
        // A floating pill over the page (owner, 2026-12-03: clean, like
        // Brilliant), clear of a notch when the page runs under it.
        "sticky top-0 z-40 w-full px-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] sm:px-6",
        // Its own layer in a page change, above the fading page (`motion.css`).
        "dr-vt-top-bar",
        // The page's own ground behind it, so what scrolls under it fades.
        "bg-gradient-to-b from-paper from-60% to-transparent pb-2",
        className,
      )}
      {...props}
    >
      {/* Under 360px (the narrowest phones) a little less room between its
          parts. Only the brand may shrink (clipped, never over the links);
          the links and the trailing buttons keep their size. */}
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-2 rounded-full border border-line bg-surface pr-2 pl-4 shadow-[0_2px_0_0_var(--color-paper-lip)] min-[360px]:gap-4 min-[360px]:pl-5 sm:pl-6">
        <div className="flex min-w-0 flex-1 items-center overflow-hidden">
          {brand ?? <Logo variant="plain" height={30} tight themed />}
        </div>
        {nav && (
          <nav className="hidden shrink-0 items-center gap-1 md:flex">
            {nav}
          </nav>
        )}
        <div className="flex flex-1 shrink-0 items-center justify-end gap-1.5 min-[360px]:gap-2">
          {trailing}
        </div>
      </div>
    </header>
  );
}

type AppBarLinkProps = React.ComponentProps<"a"> & {
  /** Render the styling onto the child element (e.g. a router <Link>). */
  asChild?: boolean;
  /** Current-page styling — drops a rush rail under the item. */
  active?: boolean;
};

/**
 * Nav link for use inside `<AppBar nav={…}>`: a pill; the page you are on
 * is a soft filled one.
 */
function AppBarLink({
  className,
  asChild = false,
  active = false,
  ...props
}: AppBarLinkProps) {
  const Comp = asChild ? Slot.Root : "a";
  return (
    <Comp
      data-slot="app-bar-link"
      data-active={active || undefined}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative inline-flex items-center rounded-full border border-transparent px-3.5 py-2",
        "text-[14.5px] font-medium text-ink-2",
        "transition-colors duration-100 ease-snap outline-none",
        "hover:bg-paper-2 hover:text-ink focus-visible:border-line focus-visible:bg-paper-2 focus-visible:text-ink",
        // The page you are on: a soft pill, in the floating bar.
        active && "bg-paper-2 text-ink",
        className,
      )}
      {...props}
    />
  );
}

export { AppBar, AppBarLink };
