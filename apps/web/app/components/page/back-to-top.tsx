/**
 * "Back to top" for a long page (owner, 2026-12-05: the course map). A
 * round button that pops in once the learner has scrolled about a screen
 * and a half, bottom right, clear of the phone's tab bar and the safe area.
 * A tap glides to the top (jumps, with reduced motion) and puts the focus
 * on the page's heading, so a keyboard or screen reader starts there too.
 *
 * No scroll listener: an IntersectionObserver watches a marker the height
 * of the distance at the top of the page, so nothing runs while scrolling.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { ChevronUpIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

export function BackToTop({
  after = "150vh",
  className,
}: {
  /** How far down before it shows, as a CSS length. */
  after?: string;
  className?: string;
}) {
  const marker = React.useRef<HTMLDivElement>(null);
  const [shown, setShown] = React.useState(false);

  React.useEffect(() => {
    const el = marker.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => {
      if (entry) setShown(!entry.isIntersecting);
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const toTop = () => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: still ? "auto" : "smooth" });
    const heading = document.querySelector<HTMLElement>("main h1");
    if (heading) {
      if (!heading.hasAttribute("tabindex")) heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  };

  return (
    <>
      <div
        ref={marker}
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 w-px"
        style={{ height: after }}
      />
      {shown ? (
        <Button
          type="button"
          variant="paper"
          size="icon"
          aria-label="Back to top"
          onClick={toTop}
          className={cn(
            "dr-pop fixed right-4 bottom-[calc(4rem+env(safe-area-inset-bottom)+1rem)] z-20 size-12 rounded-full shadow-[0_6px_18px_-8px_rgb(0_0_0/0.35)] md:right-6 md:bottom-6",
            className,
          )}
        >
          <Icon icon={ChevronUpIcon} size={22} />
        </Button>
      ) : null}
    </>
  );
}
