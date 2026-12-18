/**
 * The "Why?" sheet itself. In a file of its own because a sheet brings the
 * dialog machinery with it, which a lesson needs only if "Why?" is tapped:
 * the player fetches this after the first answer, so it is here by then.
 */
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@workspace/ui/components/ui/sheet";
import type * as React from "react";

export default function WhySheet({
  open,
  onOpenChange,
  onCloseAutoFocus,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Where the keyboard goes on close (Esc, ×, a tap outside). */
  onCloseAutoFocus?: (event: Event) => void;
  children?: React.ReactNode;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      {/* A sheet from the bottom on a phone; on a wider screen a card in the
          middle, as wide as the lesson, not the whole window. */}
      <SheetContent
        side="bottom"
        onCloseAutoFocus={onCloseAutoFocus}
        className="sm:inset-x-auto sm:bottom-6 sm:left-1/2 sm:w-[min(560px,calc(100vw-2rem))] sm:-translate-x-1/2 sm:rounded-soft sm:border"
      >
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
