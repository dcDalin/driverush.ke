import { Icon } from "@workspace/ui/components/icons/icon";
import { PauseIcon, PlayIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { Slider } from "@workspace/ui/components/ui/slider";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/ui/toggle-group";
import { useEffect, useState } from "react";
import {
  data,
  Link,
  type LoaderFunctionArgs,
  useLoaderData,
} from "react-router";

import { BoardStage } from "~/components/board-stage";
import { LiveHeader } from "~/components/live-header";
import { SampleNote } from "~/components/sample-note";
import { clockLabel, findClass } from "~/lib/classes";

/**
 * A recorded class, played back on the board (`/c/:classId/replay`,
 * docs/live/roadmap.md, phase 5): the audio and the board's moves in step,
 * with chapters and a speed. A stand-in until recordings exist: the clock,
 * the chapters and the speed work; nothing plays yet.
 */
export function loader({ params }: LoaderFunctionArgs) {
  const liveClass = findClass(params.classId ?? "", new Date());
  if (!liveClass?.recording) throw data("No such recording", { status: 404 });
  return { liveClass, recording: liveClass.recording };
}

const SPEEDS = ["1", "1.5", "2"];

export function Component() {
  const { liveClass, recording } = useLoaderData<typeof loader>();
  const length = recording.minutes * 60;
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState("1");

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setAt((s) => {
        const next = s + Number(speed);
        if (next >= length) {
          setPlaying(false);
          return length;
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [playing, speed, length]);

  const chapter = [...recording.chapters]
    .reverse()
    .find((c) => c.atMinute * 60 <= at);

  return (
    <>
      <title>{`${liveClass.title}, again · DriveRush Live`}</title>
      <LiveHeader />
      <main className="mx-auto grid max-w-5xl gap-6 px-4 py-8 lg:grid-cols-[1fr_280px]">
        <div className="flex flex-col gap-4">
          <div>
            <p className="text-xs font-semibold tracking-[0.14em] text-ink-3 uppercase">
              Watch again
            </p>
            <h1 className="font-headline text-4xl tracking-tight text-ink">
              {liveClass.title}
            </h1>
            <p className="text-sm text-ink-3">
              {liveClass.school} ·{" "}
              {liveClass.instructor === "You"
                ? "you taught"
                : liveClass.instructor}
            </p>
          </div>
          <BoardStage
            className="aspect-video w-full"
            caption={chapter?.title ?? "Replay"}
          />
          <div className="flex flex-col gap-3">
            <Slider
              value={[at]}
              max={length}
              step={1}
              onValueChange={([value]) => setAt(value ?? 0)}
              aria-label="Where in the class"
            />
            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="ink"
                size="icon"
                className="rounded-full"
                aria-label={playing ? "Pause" : "Play"}
                onClick={() => {
                  if (at >= length) setAt(0);
                  setPlaying(!playing);
                }}
              >
                <Icon icon={playing ? PauseIcon : PlayIcon} size={18} />
              </Button>
              <span className="font-money text-sm text-ink-3">
                {clockLabel(at)} / {clockLabel(length)}
              </span>
              <ToggleGroup
                type="single"
                value={speed}
                onValueChange={(value) => value && setSpeed(value)}
                aria-label="Speed"
                className="ml-auto"
              >
                {SPEEDS.map((s) => (
                  <ToggleGroupItem key={s} value={s} className="text-xs">
                    {s}×
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>
          </div>
          <SampleNote>
            Recordings are coming. This sample shows how a class will play back:
            the board and the voice, in step, with chapters.
          </SampleNote>
        </div>
        <aside className="flex flex-col gap-2" aria-label="Chapters">
          <h2 className="font-display font-semibold text-ink">Chapters</h2>
          <ol className="flex flex-col gap-1">
            {recording.chapters.map((c) => (
              <li key={c.title}>
                <Button
                  variant={chapter?.title === c.title ? "paper" : "ghost"}
                  className="w-full justify-between"
                  onClick={() => setAt(c.atMinute * 60)}
                >
                  <span className="truncate">{c.title}</span>
                  <span className="font-money text-xs text-ink-3">
                    {clockLabel(c.atMinute * 60)}
                  </span>
                </Button>
              </li>
            ))}
          </ol>
          <Button
            asChild
            variant="quiet"
            className="mt-4 self-start rounded-full"
          >
            <Link to="/">My classes</Link>
          </Button>
        </aside>
      </main>
    </>
  );
}
