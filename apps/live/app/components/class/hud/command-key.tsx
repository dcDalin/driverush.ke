/**
 * One key of the instructor's console, as a strategy game's command card
 * draws it: a square with an icon over a short word, its keyboard letter
 * in the corner, a hover card naming what it does. Pressed, it sinks.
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
import { type ComponentProps, forwardRef } from "react";

/** The key's face: the same for an order and a class control. */
export const KEY_FACE =
  "relative flex size-[64px] shrink-0 flex-col items-center justify-center gap-1 rounded-md bg-paper-2 px-1 pt-1 pb-1.5 text-[11px] leading-none font-medium text-ink-2 shadow-[inset_0_1px_0_rgb(255_255_255/0.07),0_2px_0_rgb(0_0_0/0.55)] transition-[transform,background-color,box-shadow] hover:bg-paper-3 hover:text-ink active:translate-y-px active:shadow-[inset_0_1px_0_rgb(255_255_255/0.05),0_1px_0_rgb(0_0_0/0.55)] disabled:opacity-35 disabled:shadow-none";

/** Picked or on: the room's teal, the colour of everything picked. */
export const KEY_ON =
  "bg-route-cyan/15 text-route-cyan ring-1 ring-route-cyan ring-inset hover:bg-route-cyan/20 hover:text-route-cyan";

/** Takes something away, or stops the car. */
export const KEY_DANGER = "text-rush hover:bg-rush/15 hover:text-rush";

type Props = {
  label: string;
  icon: IconDef | string;
  /** The key on the keyboard, as its cap shows it. */
  cap?: string;
  /** One line on what it does. */
  help?: string;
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
        className,
      )}
      {...props}
    >
      {swatch ? (
        <span
          aria-hidden
          className="size-[22px] rounded-full ring-1 ring-white/20"
          style={{ background: swatch }}
        />
      ) : typeof icon === "string" ? (
        <span className="font-display text-lg leading-5 font-bold">{icon}</span>
      ) : (
        <Icon
          icon={icon}
          size={22}
          className={mirrored ? "-scale-x-100" : undefined}
        />
      )}
      <span className="line-clamp-2 max-w-full text-center whitespace-normal">
        {label}
      </span>
      {cap ? (
        <kbd
          aria-hidden
          className="absolute top-1 right-1 font-mono text-[9px] leading-none text-ink-4"
        >
          {cap.length === 1 ? cap.toUpperCase() : cap}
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

/** A key with its hover card. */
export const CommandKey = forwardRef<HTMLButtonElement, Props>(
  function CommandKey(props, ref) {
    const { label, cap, help } = props;
    if (!help) return <KeyFace ref={ref} {...props} />;
    return (
      <HoverCard openDelay={400} closeDelay={0}>
        <HoverCardTrigger asChild>
          <KeyFace ref={ref} {...props} />
        </HoverCardTrigger>
        <HoverCardContent
          side="top"
          className="dark w-60 rounded-md bg-game p-3 text-ink"
        >
          <p className="flex items-center justify-between gap-2 font-display text-sm font-semibold">
            {label}
            {cap ? (
              <kbd className="rounded-sm bg-paper-3 px-1.5 py-0.5 font-mono text-[11px] font-normal text-ink-2">
                {cap.length === 1 ? cap.toUpperCase() : cap}
              </kbd>
            ) : null}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-ink-3">{help}</p>
        </HoverCardContent>
      </HoverCard>
    );
  },
);
