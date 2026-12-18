/**
 * The push opt-in (owner, 2026-12-12): "Want a heads-up before your streak
 * dies or someone overtakes you?" with Allow and Not now. Never on a first
 * visit: as a card at a proud moment (home with a streak of 3 or more, the
 * weekly board), and as a row in the streak sheet and on the notification
 * settings. The browser's own prompt only comes after Allow. On an iPhone
 * in Safari it says to add DriveRush to the home screen first (Apple sends
 * pushes only to the installed app). Signed in only.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { BellIcon, ShareIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { Spinner } from "@workspace/ui/components/ui/spinner";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import { analytics } from "~/lib/analytics";
import { useMe } from "~/lib/auth/use-me";
import {
  askedRecently,
  notNow,
  type PushState,
  pushState,
  turnOffPush,
  turnOnPush,
} from "~/lib/push/push";

type Surface = "home" | "leaderboard" | "streak_sheet" | "settings";

/** Where this phone stands; null until read (after the first paint). */
export function usePushState() {
  const [state, setState] = React.useState<PushState | null>(null);
  React.useEffect(() => {
    let live = true;
    void pushState().then((s) => {
      if (live) setState(s);
    });
    return () => {
      live = false;
    };
  }, []);
  return [state, setState] as const;
}

const ASK = "Want a heads-up before your streak dies or someone overtakes you?";

function IosSteps() {
  return (
    <>
      On iPhone, notifications come from the app on your home screen. Tap{" "}
      <span className="inline-flex translate-y-0.5 items-center gap-0.5 font-semibold">
        <Icon icon={ShareIcon} size={16} aria-label="Share" />
        Share
      </span>{" "}
      in Safari, then Add to Home Screen, and open DriveRush from there.
    </>
  );
}

export function PushOptIn({
  surface,
  variant = "card",
  className,
}: {
  surface: Surface;
  /** `card`: only when worth asking, with Not now. `row`: always says where it stands. */
  variant?: "card" | "row";
  className?: string;
}) {
  const me = useMe();
  const [state, setState] = usePushState();
  const [busy, setBusy] = React.useState(false);
  const [hidden, setHidden] = React.useState(false);

  const show =
    me !== null &&
    state !== null &&
    !hidden &&
    (variant === "row"
      ? state !== "unsupported"
      : (state === "off" || state === "install-first") && !askedRecently());

  React.useEffect(() => {
    if (show && state)
      analytics.pushOptIn({ surface, outcome: "shown", state });
    // Once per mount, for the state it was shown in.
  }, [show, state, surface]);

  if (!show || !me) return null;

  const allow = async () => {
    setBusy(true);
    const next = await turnOnPush(me.id);
    setBusy(false);
    setState(next);
    analytics.pushOptIn({
      surface,
      outcome:
        next === "on" ? "allowed" : next === "blocked" ? "blocked" : "failed",
      state: next,
    });
  };
  const later = () => {
    notNow();
    setHidden(true);
    analytics.pushOptIn({ surface, outcome: "not_now", state: state ?? "" });
  };
  const off = async () => {
    setBusy(true);
    await turnOffPush();
    setBusy(false);
    setState("off");
    analytics.pushOptIn({ surface, outcome: "turned_off", state: "off" });
  };

  const words =
    state === "on" ? (
      <>
        <span className="font-semibold">Notifications are on</span> for this
        phone.
      </>
    ) : state === "blocked" ? (
      <>
        <span className="font-semibold">Notifications are blocked</span> for
        DriveRush in this browser. Allow them in its site settings to get them.
      </>
    ) : state === "install-first" ? (
      <IosSteps />
    ) : (
      <span className="font-semibold">{ASK}</span>
    );

  return (
    <div
      data-testid="push-opt-in"
      className={cn(
        "flex flex-wrap items-center justify-between gap-x-3 gap-y-2 text-left",
        variant === "card"
          ? "rounded-md border border-ink/25 bg-surface px-4 py-3"
          : "rounded-md bg-paper-2 px-3 py-2.5",
        className,
      )}
    >
      <p className="m-0 flex min-w-0 flex-1 basis-48 items-start gap-2 text-[14px] leading-snug text-ink">
        <Icon
          icon={BellIcon}
          size={18}
          className="mt-0.5 shrink-0 text-rush"
          aria-hidden
        />
        <span>{words}</span>
      </p>
      <span className="flex items-center gap-1">
        {state === "off" && (
          <Button variant="ink" onClick={allow} disabled={busy}>
            {busy ? <Spinner /> : null}
            Allow
          </Button>
        )}
        {state === "on" && surface === "settings" && (
          <Button variant="quiet" onClick={off} disabled={busy}>
            {busy ? <Spinner /> : null}
            Turn off here
          </Button>
        )}
        {variant === "card" && (
          <Button
            variant="quiet"
            onClick={later}
            className="px-3 text-[13.5px]"
          >
            {state === "install-first" ? "Got it" : "Not now"}
          </Button>
        )}
      </span>
    </div>
  );
}
