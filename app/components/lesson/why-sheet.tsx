/**
 * The "Why?" sheet itself. In a file of its own because a sheet brings the
 * dialog machinery with it, which a lesson needs only if "Why?" is tapped:
 * the player fetches this after the first answer, so it is here by then.
 */
import type * as React from "react";

import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "~/components/ui/sheet";

export default function WhySheet({
  open,
  onOpenChange,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children?: React.ReactNode;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom">
        <SheetHeader>
          <SheetTitle>Why?</SheetTitle>
        </SheetHeader>
        <SheetBody className="pb-[max(2rem,env(safe-area-inset-bottom))] text-[16px] leading-relaxed">
          {children}
        </SheetBody>
      </SheetContent>
    </Sheet>
  );
}
