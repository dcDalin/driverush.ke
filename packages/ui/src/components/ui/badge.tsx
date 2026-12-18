import { cn } from "@workspace/ui/lib/utils";
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type * as React from "react";

const badgeVariants = cva(
  [
    // A badge stands on a hair of an edge, as a tile does.
    "inline-flex items-center gap-1.5 rounded-full border border-transparent shadow-[inset_0_-2px_0_0_rgb(0_0_0/0.12)]",
    "text-[12px] leading-none font-medium",
    "px-2 py-1 whitespace-nowrap select-none",
    "[&_svg]:size-3 [&_svg]:shrink-0",
  ].join(" "),
  {
    variants: {
      variant: {
        default: "border-line bg-surface text-ink",
        rush: "bg-rush text-primary-foreground",
        ink: "bg-ink text-paper",
        amber: "bg-amber text-amber-foreground",
        green: "bg-kenya-green text-kenya-green-foreground",
        cyan: "bg-route-cyan text-route-cyan-foreground",
        magenta: "bg-magenta text-magenta-foreground",
        blue: "bg-plate-blue text-plate-blue-foreground",
        cream: "bg-cream text-cream-foreground",
        outline: "border-line bg-transparent text-ink",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

type BadgeProps = React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & {
    asChild?: boolean;
  };

function Badge({ className, variant, asChild = false, ...props }: BadgeProps) {
  const Comp = asChild ? Slot.Root : "span";
  return (
    <Comp
      data-slot="badge"
      data-variant={variant ?? "default"}
      className={cn(badgeVariants({ variant, className }))}
      {...props}
    />
  );
}

export { Badge, badgeVariants };
export type { BadgeProps };
