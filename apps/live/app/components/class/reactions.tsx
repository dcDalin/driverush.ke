import { REACTION_WORDS, REACTIONS } from "@workspace/live-protocol/room";
import { Button } from "@workspace/ui/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/ui/popover";
import { cn } from "@workspace/ui/lib/utils";
import { type ReactNode, useState } from "react";

import { useClass } from "~/lib/class/store";

/** Reactions rising up the side of the board, with who sent them. */
export function FloatingReactions() {
  const reactions = useClass((s) => s.reactions);
  return (
    <div
      className="pointer-events-none absolute right-2 bottom-20 z-10 h-56 w-32 overflow-hidden sm:right-4"
      aria-hidden
    >
      {reactions.map((r) => (
        // Left by its lane and pulled back by as much of its own width,
        // so however long the name it stays inside the column (a phone's
        // edge included); it rises on the inner span.
        <span
          key={r.id}
          className="absolute bottom-0 max-w-full"
          style={{
            left: `${r.lane * 100}%`,
            transform: `translateX(-${r.lane * 100}%)`,
          }}
        >
          <span className="flex animate-float-up flex-col items-center">
            <span className="text-3xl drop-shadow">{r.emoji}</span>
            <span className="max-w-full truncate rounded-full bg-ink/70 px-1.5 text-xs text-paper">
              {REACTION_WORDS[r.emoji]} · {r.name}
            </span>
          </span>
        </span>
      ))}
    </div>
  );
}

/** A row of reactions to send; it closes after one. */
export function ReactionPicker({
  children,
  dark = false,
}: {
  children: ReactNode;
  /** In the dark game frame: the picker dark too. */
  dark?: boolean;
}) {
  const send = useClass((s) => s.send);
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent
        side="top"
        className={cn("w-auto p-1.5", dark && "dark bg-game text-ink")}
      >
        <div
          className="flex gap-1"
          role="group"
          aria-label="Tell the instructor"
        >
          {REACTIONS.map((emoji) => (
            <Button
              key={emoji}
              variant="ghost"
              className="h-auto min-h-14 w-16 flex-col gap-0.5 rounded-xl px-1 py-1.5 text-xs font-medium"
              onClick={() => {
                send({ type: "react", emoji });
                setOpen(false);
              }}
            >
              <span className="text-2xl leading-none" aria-hidden>
                {emoji}
              </span>
              {REACTION_WORDS[emoji]}
            </Button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
