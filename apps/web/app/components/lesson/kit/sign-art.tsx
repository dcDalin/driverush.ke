/**
 * `<SignArt slug="stop" />`: a road sign from our chart, inline in any block
 * (a card, an option, a reading). Names a sign by its page slug
 * (`road-sign-pages.ts`); `npm run lessons:check` fails on an unknown one.
 * `size="stimulus"`: the sign a question is about, large and on its own
 * line above the words (as on a test chart), not a picture in the text.
 *
 * Where it may (`useMaySpeak`: not inside an answer, not in a question
 * still being asked, the lesson's sound on), a tap says the sign's name:
 * a small speaker on its corner says so, and a ring breathes round it
 * while it talks. A second tap stops it.
 */
import "./sign-sound.css";

import { Icon } from "@workspace/ui/components/icons/icon";
import { SoundIcon } from "@workspace/ui/components/icons/icons";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import { SignImage } from "~/components/brand/sign-image";
import { signPageBySlug } from "~/lib/road-sign-pages";
import { playVoice, stopVoice } from "~/lib/sounds";

import { useMaySpeak, useSpeaking, useWarmOnView } from "./sign-voice";

const TAPPABLE = "button, a, label, [role='button'], [draggable='true']";

export function SignArt({
  slug,
  label,
  size = "md",
}: {
  slug: string;
  /** Accessible name; leave out when the words beside it name the sign. */
  label?: string;
  size?: "sm" | "md" | "lg" | "stimulus";
}) {
  const sign = signPageBySlug(slug);
  const src = sign?.audioSrc;
  const speaks = useMaySpeak() && Boolean(src);
  const speaking = useSpeaking(src);
  const warm = useWarmOnView<HTMLButtonElement>(speaks ? src : undefined);
  // Inside something that is already tapped (a sorted card, a link, a
  // turning card): a picture only, never a button in a button.
  const probe = React.useRef<HTMLSpanElement>(null);
  const [nested, setNested] = React.useState<boolean | null>(null);
  React.useLayoutEffect(() => {
    const parent = probe.current?.parentElement;
    setNested(Boolean(parent?.closest(TAPPABLE)));
  }, []);
  if (!sign) return null;
  const box = cn(
    "aspect-square rounded-soft align-middle",
    size === "stimulus"
      ? "sign-stimulus mx-auto mb-3 block w-40"
      : "inline-block",
    size === "sm" && "w-14",
    size === "md" && "w-20",
    size === "lg" && "w-28",
  );
  if (!speaks || nested !== false) {
    return (
      <span ref={probe} className="contents">
        <SignImage sign={sign} label={label} className={box} />
      </span>
    );
  }
  return (
    <span ref={probe} className="contents">
      <button
        ref={warm}
        type="button"
        data-speaking={speaking || undefined}
        aria-label={`${label ?? sign.name}. Tap to hear its name`}
        onClick={(event) => {
          // A sign in a card that turns or a step that opens: only the sign.
          event.stopPropagation();
          if (speaking) stopVoice();
          else playVoice(src);
        }}
        className={cn(
          "sign-say relative cursor-pointer border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-state-now",
          box,
        )}
      >
        <SignImage sign={sign} className="size-full rounded-[inherit]" />
        <span
          aria-hidden
          className={cn(
            "sign-say-chip absolute grid place-items-center rounded-full bg-paper text-ink-2 shadow-sm ring-1 ring-line",
            size === "sm"
              ? "-right-1 -bottom-1 size-5"
              : "-right-1.5 -bottom-1.5 size-6",
          )}
        >
          <Icon icon={SoundIcon} size={size === "sm" ? 11 : 13} />
        </span>
      </button>
    </span>
  );
}
