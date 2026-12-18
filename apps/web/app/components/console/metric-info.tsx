/**
 * The "i" beside a unit economics figure (owner, 2026-12-10: every unit
 * explained in place): what the figure is, its formula, this window's
 * numbers plugged in, how DriveRush counts it and what good looks like.
 * A card beside the button under a mouse, a sheet from the bottom on a
 * touch screen (the lesson glossary's way, `lesson/kit/term-panel.tsx`).
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { InfoIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/ui/popover";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@workspace/ui/components/ui/sheet";
import * as React from "react";

import type { MetricInfo as Info } from "~/lib/console/unit-economics";

/** A fine pointer that hovers (a mouse): a card beside the button. */
function usePointerCard() {
  const [card, setCard] = React.useState(true);
  React.useEffect(() => {
    setCard(window.matchMedia("(hover: hover) and (pointer: fine)").matches);
  }, []);
  return card;
}

function Body({ info, plugged }: { info: Info; plugged?: string }) {
  return (
    <div className="flex flex-col gap-3 text-[14px] leading-snug text-ink">
      <p className="m-0 font-semibold">{info.short}</p>
      <dl className="m-0 grid gap-2.5">
        <div>
          <dt className="text-[12px] font-semibold tracking-wide text-ink-3 uppercase">
            Formula
          </dt>
          <dd className="m-0 font-mono text-[13px]">{info.formula}</dd>
        </div>
        {plugged ? (
          <div>
            <dt className="text-[12px] font-semibold tracking-wide text-ink-3 uppercase">
              This window
            </dt>
            <dd className="m-0 rounded-xl bg-paper-2 px-2.5 py-1.5 font-money text-[13px]">
              {plugged}
            </dd>
          </div>
        ) : null}
        <div>
          <dt className="text-[12px] font-semibold tracking-wide text-ink-3 uppercase">
            How we count it
          </dt>
          <dd className="m-0 text-ink-2">{info.how}</dd>
        </div>
        <div>
          <dt className="text-[12px] font-semibold tracking-wide text-ink-3 uppercase">
            Good looks like
          </dt>
          <dd className="m-0 text-ink-2">{info.good}</dd>
        </div>
      </dl>
    </div>
  );
}

export function MetricInfo({
  info,
  plugged,
  className,
}: {
  info: Info;
  /** The formula with this window's numbers. */
  plugged?: string;
  className?: string;
}) {
  const card = usePointerCard();
  const [open, setOpen] = React.useState(false);
  const trigger = (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label={`What ${info.label} means`}
      className={className ?? "-my-1.5 size-7 rounded-full text-ink-3"}
      onClick={card ? undefined : () => setOpen(true)}
    >
      <Icon icon={InfoIcon} size={15} />
    </Button>
  );
  if (card) {
    return (
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>{trigger}</PopoverTrigger>
        <PopoverContent className="w-88 max-w-[calc(100vw-2rem)]" align="end">
          <p className="m-0 mb-2 font-display text-[20px] font-semibold">
            {info.label}
          </p>
          <Body info={info} plugged={plugged} />
        </PopoverContent>
      </Popover>
    );
  }
  return (
    <>
      {trigger}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom">
          <SheetHeader>
            <SheetTitle>{info.label}</SheetTitle>
          </SheetHeader>
          <SheetBody className="pb-[max(2rem,env(safe-area-inset-bottom))]">
            <Body info={info} plugged={plugged} />
          </SheetBody>
        </SheetContent>
      </Sheet>
    </>
  );
}
