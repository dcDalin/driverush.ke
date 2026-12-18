/**
 * Words in a lesson a learner can tap for more:
 *
 *  - `<Term id="give-way">give way</Term>`: a word of the course, from the
 *    glossary (`app/content/theory/glossary.ts`): what it means, a picture,
 *    the usual mistake;
 *  - `<Peek sign="stop">the STOP sign</Peek>`, `<Peek light="amber">`,
 *    `<Peek line="yellow-continuous">`, `<Peek scene="matatu-stage"
 *    at="freeze">`: what something looks like, without leaving the step.
 *
 * Dotted underline, tappable anywhere. A phone opens a sheet from the
 * bottom; a mouse gets a card beside the word. The panel's code (and the
 * dialog it brings) loads on the first tap.
 */
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import {
  GLOSSARY,
  type GlossaryArt,
  isGlossaryId,
} from "~/content/theory/glossary";

import { useFeel } from "../feel";

const TermPanel = React.lazy(() => import("./term-panel"));

export type PeekWhat = GlossaryArt | { scene: string; at?: string };

/**
 * Inside an answer (itself a button) a word of the course is marked, not
 * tappable: a button cannot hold a button. Its meaning is a tap away
 * everywhere else in the lesson.
 */
const InAnswerContext = React.createContext(false);

export function InAnswer({ children }: { children?: React.ReactNode }) {
  return (
    <InAnswerContext.Provider value={true}>{children}</InAnswerContext.Provider>
  );
}

/** Inside an answer button: a piece that taps must not (one button). */
export function useInAnswer(): boolean {
  return React.useContext(InAnswerContext);
}

function Tappable(props: {
  label: string;
  what: { term: string } | { peek: PeekWhat; title: string };
  children?: React.ReactNode;
}) {
  const inAnswer = React.useContext(InAnswerContext);
  if (inAnswer) {
    return (
      <span className="underline decoration-ink/35 decoration-dotted decoration-2 underline-offset-[5px]">
        {props.children}
      </span>
    );
  }
  return <TappableButton {...props} />;
}

function TappableButton({
  label,
  what,
  children,
}: {
  label: string;
  what: { term: string } | { peek: PeekWhat; title: string };
  children?: React.ReactNode;
}) {
  const feel = useFeel();
  const [open, setOpen] = React.useState(false);
  const [asked, setAsked] = React.useState(false);
  const anchor = React.useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        ref={anchor}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={label}
        onClick={() => {
          feel("tap");
          setAsked(true);
          setOpen(true);
        }}
        className={cn(
          "inline cursor-help rounded-[3px] p-0 text-left font-[inherit] text-inherit",
          "underline decoration-ink/45 decoration-dotted decoration-2 underline-offset-[5px]",
          "hover:bg-state-now-soft hover:decoration-state-now focus-visible:outline-2 focus-visible:outline-state-now",
        )}
      >
        {children}
      </button>
      {asked ? (
        <React.Suspense fallback={null}>
          <TermPanel
            open={open}
            onOpenChange={setOpen}
            anchor={anchor}
            what={what}
          />
        </React.Suspense>
      ) : null}
    </>
  );
}

export function Term({
  id,
  children,
}: {
  id: string;
  children?: React.ReactNode;
}) {
  const words =
    typeof children === "string"
      ? children
      : isGlossaryId(id)
        ? GLOSSARY[id].term
        : id;
  return (
    <Tappable label={`${words}: what it means`} what={{ term: id }}>
      {children}
    </Tappable>
  );
}

export function Peek({
  sign,
  light,
  line,
  scene,
  at,
  board,
  children,
}: {
  sign?: string;
  light?: string;
  line?: Extract<GlossaryArt, { line: string }>["line"];
  scene?: string;
  at?: string;
  /** A painted part of the model town board (`features.ts` id): its 3D still. */
  board?: string;
  children?: React.ReactNode;
}) {
  const words = typeof children === "string" ? children : "this";
  const peek: PeekWhat | null = sign
    ? { sign }
    : light
      ? { light }
      : line
        ? { line }
        : scene
          ? { scene, at }
          : board
            ? { board }
            : null;
  if (!peek) return <>{children}</>;
  return (
    <Tappable
      label={`${words}: see what it looks like`}
      what={{ peek, title: words }}
    >
      {children}
    </Tappable>
  );
}
