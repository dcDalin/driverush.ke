import { useEffect, useState } from "react";
import { data, type LoaderFunctionArgs, useLoaderData } from "react-router";

import { type ClassDone, ClassRoom } from "~/components/class/class-room";
import { ClassSummary } from "~/components/class/class-summary";
import { ClassClosed } from "~/components/room/class-closed";
import { GreenRoom, type RoomSettings } from "~/components/room/green-room";
import { WaitingRoom } from "~/components/room/waiting-room";
import { closedReason } from "~/lib/class-actions";
import { classState, findClass, isStaff } from "~/lib/classes";
import { useNow } from "~/lib/use-now";
import { useSignedIn } from "~/lib/use-signed-in";

/**
 * The class (`/c/:classId`, docs/live/overview.md, "A class from start to
 * finish"): the green room, the waiting room (learners, before the start
 * time), the class itself (`ClassRoom`), and its summary. Each stage is a
 * step on this one page, so leaving the address is leaving the class.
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
  const [done, setDone] = useState<ClassDone | null>(null);
  const staff = isStaff(liveClass.role);
  // Learners wait until the class's time; the instructor goes straight in.
  const due = staff || classState(liveClass, now) !== "opening";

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

  if (stage === "summary" && done) {
    return (
      <>
        {title}
        <ClassSummary liveClass={liveClass} {...done} />
      </>
    );
  }

  if (!due) {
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
      <ClassRoom
        liveClass={liveClass}
        name={me.name}
        stream={settings.stream}
        dataSaver={settings.dataSaver}
        onDone={(next) => {
          // The camera stops with the class.
          for (const track of settings.stream?.getTracks() ?? []) track.stop();
          setDone(next);
          setStage("summary");
        }}
      />
    </>
  );
}
