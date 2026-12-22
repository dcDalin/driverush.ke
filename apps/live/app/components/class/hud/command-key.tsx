/**
 * The keys of the class's frame, drawn as a strategy game's command card
 * draws them (docs/live/game-ui.md, rules 8 and 9): a square with an icon
 * over a short word, its keyboard letter in the corner, sinking when
 * pressed; an empty socket where a square has no order; and one tooltip
 * anatomy for every key in the frame: the name and key, what it does, and
 * why it cannot be used when it cannot.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import type { IconDef } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@workspace/ui/components/ui/hover-card";
import { cn } from "@workspace/ui/lib/utils";
import { type ComponentProps, forwardRef, type ReactNode } from "react";

/**
 * A key's size follows the screen's height (`--key`, set by the frame):
 * 48 px, 52 px on a screen 800 px high or more.
 */
export const KEY_SIZE = "[--key:48px] [@media(min-height:800px)]:[--key:52px]";

/** The key's face: the same for an order and a class control. */
export const KEY_FACE =
  "relative flex size-[var(--key,52px)] shrink-0 flex-col items-center justify-center gap-[3px] rounded-[4px] border border-white/[0.07] bg-[linear-gradient(to_bottom,rgb(255_255_255/0.07),rgb(255_255_255/0.02))] px-0.5 pt-1 pb-1 text-[11px] leading-none font-medium text-ink-2 shadow-[inset_0_1px_0_rgb(255_255_255/0.08),0_2px_0_rgb(0_0_0/0.6)] transition-[transform,background-color,box-shadow,color] hover:border-white/15 hover:bg-white/10 hover:text-ink active:translate-y-px active:shadow-[inset_0_1px_0_rgb(255_255_255/0.05),0_1px_0_rgb(0_0_0/0.6)] disabled:pointer-events-auto disabled:cursor-not-allowed disabled:opacity-35 disabled:shadow-none";

/** Picked or on: the room's teal, the colour of everything picked. */
export const KEY_ON =
  "border-route-cyan/80 bg-route-cyan/15 bg-none text-route-cyan shadow-[inset_0_0_0_1px_rgb(31_182_193/0.35),0_2px_0_rgb(0_0_0/0.6)] hover:border-route-cyan hover:bg-route-cyan/20 hover:text-route-cyan";

/** Takes something away, or stops the car. */
export const KEY_DANGER = "text-rush hover:bg-rush/15 hover:text-rush";

/** A square of the grid with no order in it. */
export function Socket() {
  return (
    <span
      aria-hidden
      className="size-[var(--key,52px)] shrink-0 rounded-[4px] bg-black/30 shadow-[inset_0_1px_3px_rgb(0_0_0/0.7),0_1px_0_rgb(255_255_255/0.03)]"
    />
  );
}

/** A key's letter as its cap shows it. */
function capOf(cap: string) {
  return cap.length === 1 ? cap.toUpperCase() : cap;
}

/**
 * The frame's tooltip, on a key or anything else: the name and its key,
 * one or two lines on what it does, a reason line when it is off.
 */
export function Tip({
  label,
  cap,
  help,
  reason,
  side = "top",
  children,
}: {
  label: string;
  cap?: string;
  help?: string;
  /** Why it cannot be used now. */
  reason?: string;
  side?: "top" | "bottom" | "left" | "right";
  children: ReactNode;
}) {
  if (!help && !reason) return <>{children}</>;
  return (
    <HoverCard openDelay={450} closeDelay={0}>
      <HoverCardTrigger asChild>{children}</HoverCardTrigger>
      <HoverCardContent
        side={side}
        sideOffset={8}
        className="dark pointer-events-none w-64 rounded-[4px] border border-white/10 bg-[#0d0f13]/95 p-2.5 text-ink shadow-xl backdrop-blur"
      >
        <p className="flex items-center justify-between gap-2 text-[13px] font-semibold">
          {label}
          {cap ? (
            <kbd className="rounded-[3px] border border-white/15 bg-white/5 px-1.5 py-0.5 font-sans text-[11px] font-semibold text-ink-2">
              {capOf(cap)}
            </kbd>
          ) : null}
        </p>
        {help ? (
          <p className="mt-1 text-xs leading-relaxed text-ink-3">{help}</p>
        ) : null}
        {reason ? (
          <p className="mt-1.5 text-xs leading-relaxed text-amber">{reason}</p>
        ) : null}
      </HoverCardContent>
    </HoverCard>
  );
}

type Props = {
  label: string;
  icon: IconDef | string;
  /** The key on the keyboard, as its cap shows it. */
  cap?: string;
  /** One line on what it does. */
  help?: string;
  /** Why it is off, said in its tooltip. */
  reason?: string;
  active?: boolean;
  danger?: boolean;
  mirrored?: boolean;
  /** A count at the top corner (hands up, people waiting). */
  count?: number;
  /** A colour in place of the icon (the paint). */
  swatch?: string;
} & Omit<ComponentProps<typeof Button>, "children">;

/** The face alone (for a menu's trigger, which needs the ref). */
export const KeyFace = forwardRef<HTMLButtonElement, Props>(function KeyFace(
  {
    label,
    icon,
    cap,
    help: _help,
    reason: _reason,
    active = false,
    danger = false,
    mirrored = false,
    count = 0,
    swatch,
    className,
    ...props
  },
  ref,
) {
  // Two words go on two lines: a smaller icon and type make room for them
  // in a 48 px key ("Turn right", "Take off" whole, not cut to one word).
  const twoLines = label.includes(" ") && label.length > 7;
  return (
    <Button
      ref={ref}
      variant="ghost"
      aria-label={label}
      aria-pressed={danger ? undefined : active}
      aria-keyshortcuts={cap}
      className={cn(
        KEY_FACE,
        active && KEY_ON,
        danger && !active && KEY_DANGER,
        twoLines && "gap-0.5",
        className,
      )}
      {...props}
    >
      {swatch ? (
        <span
          aria-hidden
          className="size-5 rounded-full ring-1 ring-white/25"
          style={{ background: swatch }}
        />
      ) : typeof icon === "string" ? (
        <span className="font-display text-base leading-5 font-bold">
          {icon}
        </span>
      ) : (
        <Icon
          icon={icon}
          size={twoLines ? 16 : 20}
          className={mirrored ? "-scale-x-100" : undefined}
        />
      )}
      <span
        className={cn(
          "line-clamp-2 max-w-full text-center whitespace-normal",
          twoLines && "text-[10px] leading-[10px]",
        )}
      >
        {label}
      </span>
      {cap ? (
        <kbd
          aria-hidden
          className="absolute top-[3px] right-[4px] font-sans text-[9px] leading-none font-semibold text-ink-4"
        >
          {capOf(cap)}
        </kbd>
      ) : null}
      {count > 0 ? (
        <span className="absolute -top-1.5 -right-1.5 min-w-5 rounded-full bg-amber px-1 text-[11px] leading-5 font-bold text-amber-foreground tabular-nums">
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </Button>
  );
});

/** A key with its tooltip. */
export const CommandKey = forwardRef<HTMLButtonElement, Props>(
  function CommandKey(props, ref) {
    const { label, cap, help, reason } = props;
    return (
      <Tip label={label} cap={cap} help={help} reason={reason}>
        <KeyFace ref={ref} {...props} />
      </Tip>
    );
  },
);
