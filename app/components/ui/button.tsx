import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type * as React from "react";

import { cn } from "~/lib/utils";

import { Spinner } from "./spinner";

const buttonVariants = cva(
  [
    // Base: a block of colour with a soft corner, raised on a lip of its own
    // darker shade (`raised` and `lip-*` in app.css; owner, 2026-12-02,
    // replacing the flat buttons of 2026-11-11). It sinks onto the lip when
    // pressed. Text-style buttons (ghost, link, quiet) stay flat.
    "group/button inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap select-none",
    "rounded-soft border border-transparent font-sans font-semibold tracking-normal",
    "transition-[background-color,border-color,color,transform] duration-150 ease-snap outline-none",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rush focus-visible:outline-solid",
    "disabled:pointer-events-none disabled:cursor-default disabled:opacity-50",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0",
  ].join(" "),
  {
    variants: {
      variant: {
        // Primary action: red, white type
        rush: "raised bg-rush text-primary-foreground lip-rush hover:brightness-105 dark:hover:brightness-110",
        // Confirming neutral action: ink block, paper type
        ink: "raised bg-ink text-paper lip-ink hover:opacity-90",
        // Cautionary, save-for-later
        amber:
          "raised bg-amber text-amber-foreground lip-amber hover:brightness-95",
        // Pass / sawa / success
        green:
          "raised bg-kenya-green text-kenya-green-foreground lip-green hover:brightness-95",
        // Quiet default: a thin outline on the page's own surface
        paper:
          "raised border-line bg-surface text-ink lip-paper hover:bg-paper-2",
        // No fill, no outline: for in-text cancel / skip
        ghost: "bg-transparent text-ink hover:bg-paper-2 active:translate-y-0",
        // Inline link styling
        link: "bg-transparent text-rush underline-offset-4 hover:underline active:translate-y-0",
        // A quiet second choice, as underlined text: "Not now", "Close"
        quiet:
          "bg-transparent px-0 font-semibold text-ink-2 underline underline-offset-4 hover:text-ink focus-visible:text-ink active:translate-y-0",
        // The same, stronger: ink type on a red underline, for a way on
        "quiet-rush":
          "bg-transparent px-0 font-bold text-ink underline decoration-rush decoration-2 underline-offset-4 hover:text-rush focus-visible:text-rush active:translate-y-0",
        // The game's own buttons, on its dark ground in both themes.
        // Gold: the one thing to do next.
        "game-gold":
          "raised border-2 border-game-gold bg-game-gold text-game-gold-foreground lip-gold hover:border-game-gold-hover hover:bg-game-gold-hover focus-visible:outline-white",
        // Over the table: a dark chip that reads on any part of the board
        game: "raised border-2 border-white/15 bg-game/85 text-white lip-game hover:bg-white/15 focus-visible:outline-white",
        // In a game panel: an outline on the panel's own dark ground
        "game-outline":
          "raised border-2 border-white/20 bg-white/5 text-white lip-game hover:bg-white/15 focus-visible:outline-white",
        // In a game panel: a quiet underlined choice
        "game-link":
          "bg-transparent px-0 text-white/75 underline underline-offset-4 hover:text-white focus-visible:text-white focus-visible:outline-white active:translate-y-0",
      },
      size: {
        sm: "h-9 px-3.5 text-[13px] lip-sm",
        default: "h-11 px-5 text-[14.5px]",
        lg: "h-13 px-7 text-[16px] lip-lg",
        // The one big action at the foot of a lesson step: a full-width pill
        xl: "h-14 w-full rounded-full px-8 text-[17px] font-bold lip-lg",
        // Circular icon button
        stamp: "size-14 rounded-full p-0 text-lg [&_svg]:size-5",
        "stamp-sm": "size-10 rounded-full p-0 text-base [&_svg]:size-4",
        // Square icon button, a thumb wide
        icon: "size-11 p-0",
        // Small square icon button, for dense desktop tools only
        "icon-sm": "size-8 p-0",
        // Inside a sentence: the sentence's own size and line
        inline:
          "h-auto gap-1 p-0 align-baseline text-[length:inherit] leading-[inherit]",
      },
    },
    compoundVariants: [
      // Text-only buttons keep no side padding at the default size: the
      // size's padding would otherwise outrank the variant's.
      {
        variant: ["quiet", "quiet-rush", "game-link"],
        size: "default",
        class: "px-0",
      },
    ],
    defaultVariants: {
      variant: "paper",
      size: "default",
    },
  },
);

type ButtonProps = React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    /** Waiting on its action: disabled, marked busy, with a spinner (shadcn's). */
    isLoading?: boolean;
  };

function Button({
  className,
  variant,
  size,
  asChild = false,
  isLoading = false,
  disabled,
  children,
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button";

  return (
    <Comp
      data-slot="button"
      data-variant={variant ?? "paper"}
      data-size={size ?? "default"}
      className={cn(buttonVariants({ variant, size, className }))}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      {...props}
    >
      {/* `asChild` hands its one child to Slot untouched (Slot needs exactly one). */}
      {asChild ? (
        children
      ) : (
        <>
          {isLoading && <Spinner aria-hidden />}
          {children}
        </>
      )}
    </Comp>
  );
}

export { Button, buttonVariants };
export type { ButtonProps };
