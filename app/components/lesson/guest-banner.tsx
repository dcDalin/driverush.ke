/**
 * On every lesson page, for a guest (owner, 2026-12-02): a strip under the
 * player's top bar, always there and never dismissed, saying their progress
 * is not saved and how to save it. A guest's progress lasts only while this
 * tab is open (`guest-visit.ts`); signing in keeps it.
 *
 * Nothing shows while the session is still being read, with accounts off,
 * or in the authoring preview (nothing is saved there for anyone).
 */
import { Icon } from "~/components/brand/icon";
import { GoogleIcon, WarningIcon } from "~/components/brand/icons";
import { Button } from "~/components/ui/button";
import { useSession } from "~/lib/auth/session";
import { googleEnabled } from "~/lib/auth/sign-in";
import { useSignInSheet } from "~/lib/auth/sign-in-sheet-store";

export function GuestBanner() {
  const session = useSession();
  const show = useSignInSheet((s) => s.show);
  if (session.status !== "signed-out") return null;
  return (
    <div
      role="status"
      data-testid="guest-banner"
      className="border-t border-state-next/30 bg-state-next-soft"
    >
      <div className="guest-strip mx-auto flex max-w-2xl items-center gap-3 px-4 py-2">
        <Icon
          icon={WarningIcon}
          size={18}
          className="shrink-0 text-state-next-foreground"
        />
        <p className="m-0 min-w-0 flex-1 text-[13.5px] leading-snug text-ink">
          <span className="font-semibold">Your progress is not saved.</span>{" "}
          {/* A short screen keeps only the first sentence (`lesson-type.css`). */}
          <span className="guest-more">
            Sign in to keep it, or it is gone when you close this tab.
          </span>
        </p>
        <Button
          type="button"
          size="sm"
          variant="ink"
          className="shrink-0"
          onClick={() => show("save-progress")}
        >
          {googleEnabled() ? <Icon icon={GoogleIcon} size={14} /> : null}
          Sign in
        </Button>
      </div>
    </div>
  );
}
