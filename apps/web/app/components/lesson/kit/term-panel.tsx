/**
 * What a tapped `<Term>` or `<Peek>` opens (`term.tsx`): a sheet from the
 * bottom on a touch screen, a card beside the word under a mouse. Its own
 * file: the dialog machinery loads only when a word is first tapped.
 */
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
} from "@workspace/ui/components/ui/popover";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@workspace/ui/components/ui/sheet";
import * as React from "react";

import {
  GLOSSARY,
  type GlossaryTerm,
  isGlossaryId,
} from "~/content/theory/glossary";
import { boardStill } from "~/lib/lesson/board-stills";
import { POSTERS } from "~/lib/lesson/world/posters.gen";

import { LAZY_PIECES } from "../lazy-blocks";
import type { PeekWhat } from "./term";

const { SignArt, LightArt, LineArt } = LAZY_PIECES;

/** A fine pointer that hovers (a mouse): a card beside the word. */
function usePointerCard() {
  const [card, setCard] = React.useState(false);
  React.useEffect(() => {
    setCard(window.matchMedia("(hover: hover) and (pointer: fine)").matches);
  }, []);
  return card;
}

function Art({ art }: { art: PeekWhat }) {
  if ("sign" in art) return <SignArt slug={art.sign} size="lg" />;
  if ("light" in art) return <LightArt show={art.light} size="lg" />;
  if ("line" in art) return <LineArt kind={art.line} />;
  if ("board" in art) {
    // The real 3D table on that part (never a flat board), and its name.
    const still = boardStill(art.board);
    return still ? (
      <img
        src={still.src}
        alt={still.alt}
        className="aspect-[4/3] w-full rounded-soft border border-line object-cover"
      />
    ) : null;
  }
  const stills = POSTERS[art.scene];
  const src = stills?.[art.at ?? "freeze"] ?? stills?.start;
  return src ? (
    <img
      src={src}
      alt=""
      className="aspect-[4/3] w-full rounded-soft border border-line object-cover"
    />
  ) : null;
}

function Body({
  title,
  entry,
  art,
}: {
  title: string;
  entry?: GlossaryTerm;
  art?: PeekWhat;
}) {
  return (
    <div className="flex flex-col gap-3">
      {art ? (
        <div className="grid place-items-center rounded-soft bg-paper-2 p-3">
          <Art art={art} />
        </div>
      ) : null}
      {entry ? (
        <>
          <p className="lt-body m-0 font-semibold text-ink">{entry.short}</p>
          {entry.more ? (
            <p className="lt-small m-0 text-ink">{entry.more}</p>
          ) : null}
          {entry.source ? (
            <p className="m-0 text-[12.5px] text-ink-2">
              From the {entry.source}
            </p>
          ) : null}
        </>
      ) : (
        <p className="sr-only">{title}</p>
      )}
    </div>
  );
}

export default function TermPanel({
  open,
  onOpenChange,
  anchor,
  what,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  anchor: React.RefObject<HTMLButtonElement | null>;
  what: { term: string } | { peek: PeekWhat; title: string };
}) {
  const card = usePointerCard();
  const entry: GlossaryTerm | undefined =
    "term" in what && isGlossaryId(what.term) ? GLOSSARY[what.term] : undefined;
  const title = entry?.term ?? ("title" in what ? what.title : "");
  const art = "peek" in what ? what.peek : entry?.art;
  const body = <Body title={title} entry={entry} art={art} />;

  if (card) {
    return (
      <Popover open={open} onOpenChange={onOpenChange}>
        <PopoverAnchor
          virtualRef={anchor as React.RefObject<HTMLButtonElement>}
        />
        <PopoverContent className="w-80" sideOffset={8}>
          <p className="lt-heading m-0 mb-2 text-[22px]">{title}</p>
          {body}
        </PopoverContent>
      </Popover>
    );
  }
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="sm:inset-x-auto sm:bottom-6 sm:left-1/2 sm:w-[min(520px,calc(100vw-2rem))] sm:-translate-x-1/2 sm:rounded-soft sm:border"
      >
        <SheetHeader>
          <SheetTitle className="lt-heading">{title}</SheetTitle>
        </SheetHeader>
        <SheetBody className="pb-[max(2rem,env(safe-area-inset-bottom))]">
          {body}
        </SheetBody>
      </SheetContent>
    </Sheet>
  );
}
