/**
 * shadcn's card, in the house look: a surface panel with a hairline border
 * and a soft corner. `asChild` puts the card's look on its child (a link).
 * The card holds its own bottom padding, so it ends evenly whatever comes
 * last: header, content or footer.
 */
import { cn } from "@workspace/ui/lib/utils";
import { Slot } from "radix-ui";
import type * as React from "react";

function Card({
  className,
  asChild = false,
  ...props
}: React.ComponentProps<"div"> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "div";
  return (
    <Comp
      data-slot="card"
      className={cn(
        // A resting card stands on a hairline edge of its own (depth, `app.css`).
        "flex flex-col gap-4 rounded-3xl border border-line bg-surface pb-5 text-ink shadow-[0_3px_0_0_var(--color-paper-lip)]",
        className,
      )}
      {...props}
    />
  );
}

function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-header"
      className={cn("flex flex-col gap-1.5 px-5 pt-5", className)}
      {...props}
    />
  );
}

function CardTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-title"
      className={cn(
        "font-display text-[17px] font-semibold tracking-tight",
        className,
      )}
      {...props}
    />
  );
}

function CardDescription({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-description"
      className={cn("text-[14px] text-ink-3", className)}
      {...props}
    />
  );
}

function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-content"
      // Empty (nothing to show yet), it takes no room or gap.
      className={cn("px-5 empty:hidden", className)}
      {...props}
    />
  );
}

function CardFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-footer"
      className={cn("flex items-center gap-2 px-5", className)}
      {...props}
    />
  );
}

export {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
};
