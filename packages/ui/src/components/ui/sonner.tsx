import * as React from "react";
import { Toaster as Sonner, type ToasterProps } from "sonner";

/**
 * Upright screens keep their one thing to do at the bottom: the board's
 * action bar, the phone's tab bar. A toast there covered "Next card" and
 * "Find it on the board" for its whole 10 s, so on an upright screen toasts
 * come down from the top. Wide and sideways screens keep them bottom right,
 * clear of the board's panel on the left. The same test as the board's own
 * layout (`board-player.tsx`).
 */
const UPRIGHT = "(max-aspect-ratio: 1/1)";

function subscribe(change: () => void) {
  const query = window.matchMedia(UPRIGHT);
  query.addEventListener("change", change);
  return () => query.removeEventListener("change", change);
}

function useUpright() {
  return React.useSyncExternalStore(
    subscribe,
    () => window.matchMedia(UPRIGHT).matches,
    () => false,
  );
}

function Toaster({ ...props }: ToasterProps) {
  const upright = useUpright();
  return (
    <Sonner
      position={upright ? "top-center" : "bottom-right"}
      // Below the header (65px under a notch or the installed app's status
      // bar), never over it: a toast must not cover Sign in or the
      // lesson's bar.
      mobileOffset={{ top: "calc(env(safe-area-inset-top) + 73px)" }}
      // Project default: ink panel, paper text, rush stamp shadow. Per-toast
      // overrides still work via the `style`/`className` props on toast().
      toastOptions={{
        unstyled: true,
        classNames: {
          toast: [
            "grid w-full max-w-[420px] grid-cols-[auto_1fr_auto] items-center gap-3",
            "border border-line bg-ink px-3.5 py-3 text-paper rounded-lg",
            "shadow-stamp-rush",
          ].join(" "),
          icon: [
            "flex size-8 items-center justify-center border border-paper bg-rush text-white rounded-lg",
            "font-display text-sm font-bold",
          ].join(" "),
          title: [
            "font-display text-[13px] font-bold tracking-tight text-paper",
          ].join(" "),
          description: "text-[12px] text-paper/80",
          actionButton: [
            "ml-auto shrink-0 whitespace-nowrap bg-transparent font-sans text-[11px] font-semibold uppercase tracking-wider text-paper",
            "hover:underline focus-visible:underline outline-none cursor-pointer",
          ].join(" "),
          cancelButton: [
            "bg-transparent font-sans text-[11px] font-semibold uppercase tracking-wider text-paper/70",
            "hover:text-paper focus-visible:text-paper outline-none cursor-pointer",
          ].join(" "),
          closeButton: [
            "border border-paper bg-transparent text-paper rounded-lg",
            "hover:bg-paper hover:text-ink",
          ].join(" "),
        },
      }}
      {...props}
    />
  );
}

export { Toaster };
