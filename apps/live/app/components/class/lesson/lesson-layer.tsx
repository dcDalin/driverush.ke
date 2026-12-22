/**
 * Following the lesson (docs/live/live-together.md): what keeps a learner
 * with the instructor and lets them learn from it, and the instructor's
 * side of it.
 *
 * - `FollowFrame`: the board wears the instructor's colour while the
 *   learner follows them, says so, and offers "Follow" again after the
 *   learner looked round by hand (`F`). Presenting holds them.
 * - `LessonStrip`: the step the class is on, over the board. The
 *   instructor sets it there; a learner reads it.
 * - `CatchUpCard`: back from another app, what was missed.
 * - `ClassNotes`: every step, line, labelled ping and poll answer of the
 *   class, to read again.
 * - `FacePile`: who is teaching (the presenter ringed) and how many watch.
 * - `SayBox`: the instructor's line beside their cursor (`/`).
 */
import { CURSOR_SAY_MAX, TOPIC_MAX } from "@workspace/live-protocol/room";
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  BookIcon,
  CheckIcon,
  CloseIcon,
  EditIcon,
  FinishIcon,
  HistoryIcon,
  MinusIcon,
  PinIcon,
  PlusIcon,
  PointerIcon,
} from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { Input } from "@workspace/ui/components/ui/input";
import { cn } from "@workspace/ui/lib/utils";
import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";

import {
  colourOf,
  initialsOf,
  leadOf,
  shortName,
  watching,
} from "~/lib/class/presence";
import { type Note, useClass, useDriving } from "~/lib/class/store";

/** How long a line stays beside the cursor, ms. */
const SAY_MS = 10_000;

function typing(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target.tagName === "INPUT" ||
      target.tagName === "TEXTAREA" ||
      target.tagName === "SELECT")
  );
}

/**
 * The board's frame while a learner follows someone, in their colour, with
 * who it is; "Follow" again once they looked round by hand.
 */
export function FollowFrame({ className }: { className?: string }) {
  const follow = useClass((s) => s.follow);
  const setFollow = useClass((s) => s.setFollow);
  const lead = useClass((s) => leadOf(s.room));
  const colour = useClass((s) => (lead ? colourOf(s.room, lead.id) : null));
  const presenting = useClass((s) => Boolean(s.room.presenter));
  const live = useClass((s) => s.room.status === "live");
  const driving = useDriving();

  // `F`: follow the instructor again.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key.toLowerCase() !== "f" || driving) return;
      setFollow("instructor");
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [driving, setFollow]);

  if (!lead || !colour || driving || !live) return null;
  const name = shortName(lead.name);
  const following = follow === "instructor";

  return (
    <>
      {following ? (
        <div
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-0 rounded-[inherit]",
            presenting ? "border-[3px]" : "border-2",
          )}
          style={{ borderColor: colour }}
        />
      ) : null}
      <div
        className={cn(
          "pointer-events-auto absolute top-2 right-2 flex items-center",
          className,
        )}
      >
        {following ? (
          <span
            role="status"
            className="flex h-7 items-center gap-1.5 rounded-[4px] pr-1 pl-2 text-xs font-bold text-[#0d0f13] shadow-md"
            style={{ background: colour }}
          >
            <Icon icon={PointerIcon} size={14} />
            {/* Short on a phone, where the board's status shares the line. */}
            <span className="md:hidden">
              {presenting ? "Presenting" : "Following"}
            </span>
            <span className="max-md:hidden">
              {presenting ? `${name} is presenting` : `Following ${name}`}
            </span>
            {presenting ? (
              <span className="w-1" />
            ) : (
              <button
                type="button"
                aria-label={`Stop following ${name}`}
                onClick={() => setFollow("free")}
                className="grid size-5 cursor-pointer place-items-center rounded-[3px] hover:bg-black/15"
              >
                <Icon icon={CloseIcon} size={12} />
              </button>
            )}
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setFollow("instructor")}
            className="dark flex h-7 cursor-pointer items-center gap-1.5 rounded-[4px] bg-[#0d0f13]/90 px-2 text-xs font-semibold text-ink shadow-md ring-1 ring-inset hover:bg-[#0d0f13]"
            style={{ ["--tw-ring-color" as string]: colour }}
          >
            <span
              aria-hidden
              className="size-2 rounded-full"
              style={{ background: colour }}
            />
            Follow<span className="max-md:hidden"> {name}</span>
            <kbd className="hidden rounded-[3px] bg-white/10 px-1 font-sans text-[10px] text-ink-3 md:inline">
              F
            </kbd>
          </button>
        )}
      </div>
    </>
  );
}

/** "Step 2 of 4" and four marks, the step's own one filled. */
function Steps({ step, of }: { step: number; of: number }) {
  return (
    <span className="flex shrink-0 items-center gap-1.5">
      <span className="text-[11px] font-bold text-route-cyan tabular-nums">
        Step {step} of {of}
      </span>
      <span aria-hidden className="flex gap-0.5">
        {Array.from({ length: of }, (_, i) => (
          <span
            key={i}
            className={cn(
              "h-1.5 w-3 rounded-full",
              i < step ? "bg-route-cyan" : "bg-white/15",
            )}
          />
        ))}
      </span>
    </span>
  );
}

/**
 * The step the class is on, along the top of the board. A learner reads
 * it; the instructor writes it, and moves it on with the arrows.
 */
export function LessonStrip({
  staff,
  className,
}: {
  staff: boolean;
  className?: string;
}) {
  const topic = useClass((s) => s.room.topic);
  const exercise = useClass((s) => s.room.exercise?.name ?? null);
  const send = useClass((s) => s.send);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState("");
  const [of, setOf] = useState(4);

  if (!staff && !topic && !exercise) return null;

  const set = (t: string | null, step: number | null, steps: number | null) =>
    send({ type: "topic", title: t, step, of: steps });

  const save = (e: FormEvent) => {
    e.preventDefault();
    const t = title.trim();
    if (t) set(t, topic?.step ?? 1, of);
    else set(null, null, null);
    setEditing(false);
  };

  const step = topic?.step ?? null;
  const steps = topic?.of ?? null;

  return (
    <div
      className={cn(
        "dark flex min-h-9 shrink-0 items-center gap-x-3 gap-y-1 border-b border-black/60 bg-[#0d0f13] px-3 py-1 text-ink max-md:flex-wrap",
        className,
      )}
    >
      <Icon icon={BookIcon} size={15} className="shrink-0 text-route-cyan" />
      {editing ? (
        <form
          onSubmit={save}
          className="flex min-w-0 flex-1 items-center gap-2"
        >
          <Input
            autoFocus
            value={title}
            maxLength={TOPIC_MAX}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setEditing(false)}
            placeholder="What is the class on now? e.g. Who has priority"
            aria-label="What the class is on now"
            className="h-7 min-w-0 flex-1 text-sm"
          />
          <label className="flex shrink-0 items-center gap-1 text-xs text-ink-3">
            Steps
            <Input
              type="number"
              min={1}
              max={20}
              value={of}
              onChange={(e) =>
                setOf(Math.min(20, Math.max(1, Number(e.target.value) || 1)))
              }
              className="h-7 w-14 text-sm"
            />
          </label>
          <Button type="submit" size="sm" className="h-7 rounded-[4px]">
            Show the class
          </Button>
        </form>
      ) : topic ? (
        <div className="flex min-w-0 flex-1 items-center gap-3">
          {step && steps ? <Steps step={step} of={steps} /> : null}
          <p className="line-clamp-2 min-w-0 text-sm leading-tight font-semibold text-ink">
            {topic.title}
          </p>
        </div>
      ) : staff ? (
        <p className="min-w-0 flex-1 truncate text-sm text-ink-3">
          Tell the class what you are teaching now, step by step.
        </p>
      ) : (
        <span className="flex-1" />
      )}
      {exercise && !editing ? <ExerciseChip name={exercise} /> : null}
      {staff && !editing ? (
        <div className="flex shrink-0 items-center gap-1">
          {topic && step && steps ? (
            <>
              <Button
                variant="ghost"
                size="icon"
                aria-label="The step before"
                disabled={step <= 1}
                onClick={() => set(topic.title, step - 1, steps)}
                className="size-7 rounded-[4px] text-ink-2"
              >
                <Icon icon={MinusIcon} size={14} />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="The next step"
                disabled={step >= steps}
                onClick={() => {
                  setTitle("");
                  setOf(steps);
                  set(topic.title, step + 1, steps);
                  setEditing(true);
                }}
                className="size-7 rounded-[4px] text-ink-2"
              >
                <Icon icon={PlusIcon} size={14} />
              </Button>
            </>
          ) : null}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setTitle(topic?.title ?? "");
              setOf(topic?.of ?? 4);
              setEditing(true);
            }}
            className="h-7 gap-1 rounded-[4px] px-2 text-xs text-ink-2"
          >
            <Icon icon={EditIcon} size={14} />
            {topic ? "Change" : "Add a step"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

/**
 * The exercise on the board (docs/live/exercises.md): what the drive from
 * the start to the finish is for, beside the topic, so every screen knows
 * what the driver is trying to do.
 */
function ExerciseChip({ name }: { name: string }) {
  return (
    <p
      className="flex max-w-[55%] min-w-0 shrink items-center gap-1.5 rounded-[10px] bg-kenya-green/15 py-0.5 pr-2.5 pl-1.5 text-xs leading-tight font-semibold text-ink ring-1 ring-kenya-green/50 max-md:order-last max-md:max-w-full max-md:basis-full"
      title={`Exercise: ${name}`}
    >
      <Icon icon={FinishIcon} size={13} className="shrink-0 text-kenya-green" />
      <span className="sr-only">Exercise: </span>
      <span className="line-clamp-2">{name}</span>
    </p>
  );
}

/** Back from another app: what was said and done meanwhile. */
export function CatchUpCard({ className }: { className?: string }) {
  const catchUp = useClass((s) => s.catchUp);
  const dismiss = useClass((s) => s.dismissCatchUp);
  const setFollow = useClass((s) => s.setFollow);
  const lead = useClass((s) => leadOf(s.room));
  if (!catchUp) return null;
  const minutes = Math.round(catchUp.seconds / 60);
  const away =
    catchUp.seconds < 90 ? `${catchUp.seconds} seconds` : `${minutes} minutes`;
  return (
    <section
      aria-label="What you missed"
      className={cn(
        "dark pointer-events-auto w-full max-w-sm rounded-[6px] bg-[#0d0f13]/95 p-3 text-ink shadow-xl ring-1 ring-route-cyan/50",
        className,
      )}
    >
      <header className="mb-2 flex items-center gap-2">
        <Icon icon={HistoryIcon} size={16} className="text-route-cyan" />
        <h2 className="flex-1 text-sm font-bold">
          While you were away ({away})
        </h2>
      </header>
      {catchUp.notes.length ? (
        <ul className="mb-2 flex flex-col gap-1.5">
          {catchUp.notes.map((n) => (
            <NoteLine key={n.id} note={n} />
          ))}
        </ul>
      ) : null}
      {catchUp.changes ? (
        <p className="mb-2 text-xs text-ink-3">
          {catchUp.changes === 1
            ? "One change on the board."
            : `${catchUp.changes} changes on the board.`}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button
          size="sm"
          className="h-8 flex-1 rounded-[4px]"
          onClick={() => {
            setFollow("instructor");
            dismiss();
          }}
        >
          {lead ? `Back to ${shortName(lead.name)}` : "Back to the class"}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="h-8 rounded-[4px] text-ink-2"
          onClick={dismiss}
        >
          Close
        </Button>
      </div>
    </section>
  );
}

const NOTE_ICON = {
  topic: BookIcon,
  say: PointerIcon,
  ping: PinIcon,
  answer: CheckIcon,
} as const;

function NoteLine({ note, className }: { note: Note; className?: string }) {
  return (
    <li className={cn("flex gap-2 text-sm leading-snug", className)}>
      <Icon
        icon={NOTE_ICON[note.kind]}
        size={14}
        className={cn(
          "mt-0.5 shrink-0",
          note.kind === "answer" ? "text-kenya-green" : "text-route-cyan",
        )}
      />
      <span className="min-w-0">
        {note.kind === "topic" ? (
          <>
            {note.step ? (
              <span className="mr-1.5 text-xs font-bold text-route-cyan">
                {note.step}
              </span>
            ) : null}
            <span className="font-semibold">{note.text}</span>
          </>
        ) : note.kind === "answer" ? (
          <>
            <span className="mr-1.5 text-xs font-bold text-kenya-green">
              Answer
            </span>
            {note.text}
          </>
        ) : (
          <>
            {note.text}
            {note.by ? (
              <span className="ml-1.5 text-xs text-ink-3">
                {shortName(note.by)}
              </span>
            ) : null}
          </>
        )}
      </span>
    </li>
  );
}

/**
 * The class's notes as they happen, for a learner to read again: each
 * step a heading, what was said under it, each poll's answer.
 */
export function ClassNotes({ className }: { className?: string }) {
  const notes = useClass((s) => s.notes);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [notes.length]);
  if (!notes.length) {
    return (
      <p className={cn("p-2 text-sm text-ink-3", className)}>
        The instructor's steps, what they point out and each poll's answer
        gather here, to read again after class.
      </p>
    );
  }
  return (
    <div className={cn("h-full overflow-y-auto pr-1", className)}>
      <ul className="flex flex-col gap-2 p-1">
        {notes.map((n) => (
          <NoteLine
            key={n.id}
            note={n}
            className={n.kind === "topic" ? "mt-1 first:mt-0" : undefined}
          />
        ))}
      </ul>
      <div ref={end} />
    </div>
  );
}

/** Who is teaching (the presenter ringed), then how many learners. */
export function FacePile({ className }: { className?: string }) {
  // One string, so the faces redraw only when someone teaching changes.
  const key = useClass((s) =>
    Object.values(s.room.people)
      .filter((p) => p.connected && p.role !== "learner")
      .sort((a, b) => (a.role === "host" ? -1 : b.role === "host" ? 1 : 0))
      .map((p) =>
        [p.id, p.name, colourOf(s.room, p.id), s.room.presenter === p.id].join(
          "\t",
        ),
      )
      .join("\n"),
  );
  const staff = useMemo(
    () =>
      key
        ? key.split("\n").map((row) => {
            const [id, name, colour, presenting] = row.split("\t");
            return {
              id: id!,
              name: name!,
              colour: colour!,
              presenting: presenting === "true",
            };
          })
        : [],
    [key],
  );
  const here = useClass((s) => watching(s.room).here);
  return (
    <div className={cn("flex shrink-0 items-center", className)}>
      <div className="flex -space-x-1.5">
        {staff.map((p) => (
          <span
            key={p.id}
            title={p.presenting ? `${p.name}, presenting` : p.name}
            className={cn(
              "grid size-7 place-items-center rounded-full text-[10px] font-bold text-[#0d0f13] ring-2 ring-[#16191f]",
              p.presenting && "outline-2 outline-offset-1",
            )}
            style={{ background: p.colour, outlineColor: p.colour }}
          >
            {initialsOf(p.name)}
          </span>
        ))}
      </div>
      <span className="ml-2 text-xs font-semibold text-ink-3 tabular-nums">
        {here} {here === 1 ? "learner" : "learners"}
      </span>
    </div>
  );
}

/**
 * The instructor's line beside their cursor: `/` opens it, Enter shows it
 * to the class for ten seconds, Escape drops it.
 */
export function SayBox({ className }: { className?: string }) {
  const saying = useClass((s) => s.saying);
  const setSaying = useClass((s) => s.setSaying);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key !== "/") return;
      e.preventDefault();
      setOpen(true);
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, []);

  useEffect(() => {
    if (!saying) return;
    const t = window.setTimeout(() => setSaying(null), SAY_MS);
    return () => window.clearTimeout(t);
  }, [saying, setSaying]);

  if (!open && !saying) return null;
  return (
    <div
      className={cn(
        "dark pointer-events-auto flex w-[min(28rem,calc(100%-1rem))] items-center gap-2 rounded-[6px] bg-[#0d0f13]/95 p-1.5 shadow-xl ring-1 ring-route-cyan/50",
        className,
      )}
    >
      <Icon
        icon={PointerIcon}
        size={15}
        className="ml-1 shrink-0 text-route-cyan"
      />
      {open ? (
        <form
          className="flex min-w-0 flex-1 items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const line = text.trim();
            setSaying(line || null);
            setText("");
            setOpen(false);
          }}
        >
          <Input
            autoFocus
            value={text}
            maxLength={CURSOR_SAY_MAX}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setText("");
                setOpen(false);
              }
            }}
            onBlur={() => !text && setOpen(false)}
            placeholder="Say it at your pointer, e.g. Mirror, signal, then move"
            aria-label="A line beside your pointer"
            className="h-7 min-w-0 flex-1 border-0 bg-transparent text-sm shadow-none focus-visible:ring-0"
          />
          <span className="shrink-0 text-[11px] text-ink-4 tabular-nums">
            {text.length}/{CURSOR_SAY_MAX}
          </span>
        </form>
      ) : (
        <>
          <p className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">
            {saying}
          </p>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Take the line away"
            onClick={() => setSaying(null)}
            className="size-7 rounded-[4px] text-ink-2"
          >
            <Icon icon={CloseIcon} size={14} />
          </Button>
        </>
      )}
    </div>
  );
}
