/**
 * Reading that is folded away until asked for, so a page that is for doing
 * something stays short. It is a native <details>: the text is in the server's
 * HTML whether open or not, which is what search engines read, and it opens
 * without JavaScript.
 *
 * A link to a heading inside a fold opens the fold first (`useHashOpens`),
 * so nothing that used to be reachable by `#anchor` is lost.
 *
 * It is a soft card on the paper lip, in the clean look (owner,
 * 2026-12-03).
 */
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

/** Open every fold around the element the address's `#hash` names. */
function openHashTarget() {
  const id = decodeURIComponent(window.location.hash.slice(1));
  if (!id) return;
  const target = document.getElementById(id);
  if (!target) return;
  let changed = false;
  for (let el: HTMLElement | null = target; el; el = el.parentElement) {
    if (el instanceof HTMLDetailsElement && !el.open) {
      el.open = true;
      changed = true;
    }
  }
  // The browser tried to scroll before the fold was open, and got nowhere.
  if (changed) target.scrollIntoView({ block: "start" });
}

/** Call once on a page that has folds. */
export function useHashOpens() {
  React.useEffect(() => {
    openHashTarget();
    window.addEventListener("hashchange", openHashTarget);
    return () => window.removeEventListener("hashchange", openHashTarget);
  }, []);
}

export function GuideFold({
  title,
  hint,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<"details">, "title"> & {
  /** What is inside, as a learner would ask for it. */
  title: React.ReactNode;
  /** A few words beside the title, such as how long the reading is. */
  hint?: React.ReactNode;
}) {
  return (
    <details
      data-slot="guide-fold"
      className={cn(
        "group scroll-mt-20 overflow-hidden rounded-3xl border border-line bg-surface shadow-[0_3px_0_0_var(--color-paper-lip)]",
        className,
      )}
      {...props}
    >
      <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 transition-colors outline-none hover:bg-paper-2 focus-visible:bg-paper-2 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="block font-display text-[17px] leading-tight font-semibold tracking-tight text-ink">
            {title}
          </span>
          {hint && (
            <span className="mt-1 block text-[14px] leading-snug text-ink-3">
              {hint}
            </span>
          )}
        </span>
        <span
          aria-hidden
          className="grid size-9 shrink-0 place-items-center rounded-full bg-paper-2 font-display text-[20px] leading-none font-semibold text-rush before:content-['+'] group-open:before:content-['−']"
        />
      </summary>
      <div className="px-4 pt-1 pb-6 sm:px-5">{children}</div>
    </details>
  );
}
