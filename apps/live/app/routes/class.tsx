import { useEffect, useState } from "react";
import { data, type LoaderFunctionArgs, useLoaderData } from "react-router";

import { ClassClosed } from "~/components/room/class-closed";
import { GreenRoom, type RoomSettings } from "~/components/room/green-room";
import { HostRoom } from "~/components/room/host-room";
import { ClassSummary, LearnerRoom } from "~/components/room/learner-room";
import { WaitingRoom } from "~/components/room/waiting-room";
import { closedReason } from "~/lib/class-actions";
import { classState, findClass, isStaff } from "~/lib/classes";
import { useNow } from "~/lib/use-now";
import { useSignedIn } from "~/lib/use-signed-in";

/**
 * The class (`/c/:classId`, docs/live/overview.md, "A class from start to
 * finish"): the green room, the waiting room (learners, before the start),
 * the class, and its summary. Each stage is a step on this one page, so
 * leaving the address is leaving the class.
 */
export function loader({ params }: LoaderFunctionArgs) {
  const now = new Date();
  const liveClass = findClass(params.classId ?? "", now);
  if (!liveClass) throw data("No such class", { status: 404 });
  return { liveClass, now };
}

type Stage = "green" | "room" | "summary";

export function Component() {
  const { liveClass, now: loadedAt } = useLoaderData<typeof loader>();
  const { me, env } = useSignedIn();
  const now = useNow(loadedAt, 1000);
  const [stage, setStage] = useState<Stage>("green");
  const [settings, setSettings] = useState<RoomSettings>({
    stream: null,
    dataSaver: false,
  });
  const [startedAt, setStartedAt] = useState<number | null>(() =>
    classState(liveClass, loadedAt) === "live"
      ? liveClass.startsAt.getTime()
      : null,
  );
  const [summary, setSummary] = useState({
    seconds: 0,
    drivers: [] as string[],
    left: false,
  });
  const staff = isStaff(liveClass.role);
  const started = startedAt !== null;
  const seconds = started ? (now.getTime() - startedAt) / 1000 : 0;

  // The class starts on its own for learners once its time comes (the host's
  // "Start class" in a real one).
  useEffect(() => {
    if (!staff && !started && classState(liveClass, now) === "live") {
      setStartedAt(liveClass.startsAt.getTime());
    }
  }, [staff, started, liveClass, now]);

  // The camera stops when the page is left.
  useEffect(
    () => () => {
      for (const track of settings.stream?.getTracks() ?? []) track.stop();
    },
    [settings.stream],
  );

  const title = <title>{`${liveClass.title} · DriveRush Live`}</title>;

  if (stage !== "summary" && closedReason(liveClass, loadedAt)) {
    return (
      <>
        {title}
        <ClassClosed
          liveClass={liveClass}
          now={loadedAt}
          mainOrigin={env.MAIN_ORIGIN}
        />
      </>
    );
  }

  if (stage === "green") {
    return (
      <>
        {title}
        <GreenRoom
          liveClass={liveClass}
          name={me.name}
          onReady={(next) => {
            setSettings(next);
            setStage("room");
          }}
        />
      </>
    );
  }

  if (stage === "summary") {
    return (
      <>
        {title}
        <ClassSummary liveClass={liveClass} {...summary} />
      </>
    );
  }

  if (!staff && !started) {
    return (
      <>
        {title}
        <WaitingRoom liveClass={liveClass} now={now} waiting={23} />
      </>
    );
  }

  return (
    <>
      {title}
      {staff ? (
        <HostRoom
          liveClass={liveClass}
          name={me.name}
          stream={settings.stream}
          started={started}
          seconds={seconds}
          onStart={() => setStartedAt(Date.now())}
          onEnd={({ drivers }) => {
            setSummary({ seconds, drivers, left: !started });
            setStage("summary");
          }}
        />
      ) : (
        <LearnerRoom
          liveClass={liveClass}
          name={me.name}
          seconds={seconds}
          dataSaver={settings.dataSaver}
          onLeave={() => {
            setSummary({ seconds, drivers: [], left: true });
            setStage("summary");
          }}
        />
      )}
    </>
  );
}
