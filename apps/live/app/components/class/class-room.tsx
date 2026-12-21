import {
  ALL_PERMS,
  NO_PERMS,
  type Person,
} from "@workspace/live-protocol/room";
import { useEffect, useRef, useState } from "react";
import { useStore } from "zustand";

import { connectMock } from "~/lib/class/mock-class";
import { SchoolContext, useSchoolOf } from "~/lib/class/school";
import {
  type Bye,
  ClassContext,
  createClassStore,
  type Note,
} from "~/lib/class/store";
import { useAwayWatch } from "~/lib/class/use-away-watch";
import { isStaff, type LiveClass } from "~/lib/classes";
import { useSignedIn } from "~/lib/use-signed-in";

import { BoardDrag } from "./board/board-drag";
import { HostScreen } from "./host/host-screen";
import { LearnerScreen } from "./learner/learner-screen";

export type ClassDone = {
  seconds: number;
  drivers: string[];
  /** The learner's class notes, to read again after class. */
  notes: Note[];
  /** Why this person is out of the class. */
  reason: Bye | "left";
};

/**
 * One class on this screen: its store, joined to the class (the mock in
 * the page until the Durable Object is built), and the screen for this
 * person's role. `onDone` once they are out of it, whoever ended it.
 */
export function ClassRoom({
  liveClass,
  name,
  stream,
  dataSaver,
  onDone,
}: {
  liveClass: LiveClass;
  name: string;
  stream: MediaStream | null;
  dataSaver: boolean;
  onDone: (done: ClassDone) => void;
}) {
  const staff = isStaff(liveClass.role);
  const hasVideo = Boolean(stream?.getVideoTracks().length);
  const [store] = useState(() =>
    createClassStore({ me: "me", staff, dataSaver, camOn: hasVideo }),
  );
  const bye = useStore(store, (s) => s.bye);
  const { env } = useSignedIn();
  const school = useSchoolOf(
    env,
    liveClass.school,
    liveClass.id.startsWith("sample-"),
  );
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const me: Person = {
      id: "me",
      name,
      role: liveClass.role,
      perms: staff ? ALL_PERMS : NO_PERMS,
      hand: null,
      asked: null,
      // An instructor starts with the microphone open; learners listen.
      mic: staff,
      camera: staff && hasVideo,
      connected: true,
      joinedAt: Date.now(),
    };
    const connection = connectMock(me, store.getState().receive, {
      instructor: liveClass.instructor,
    });
    store.getState().setConnection(connection.send);
    return () => {
      store.getState().setConnection(null);
      connection.close();
    };
  }, [store, name, liveClass.role, liveClass.instructor, staff, hasVideo]);

  const finish = (reason: ClassDone["reason"]) => {
    const s = store.getState();
    const startedAt = s.room.startedAt;
    done.current({
      seconds: startedAt ? (Date.now() - startedAt) / 1000 : 0,
      drivers: s.drivers,
      notes: s.notes,
      reason,
    });
  };

  // The class ended, or this person was taken out of it.
  useEffect(() => {
    if (!bye) return;
    const timer = setTimeout(() => finish(bye), bye === "ended" ? 1200 : 0);
    return () => clearTimeout(timer);
    // `finish` reads the store when it runs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bye]);

  return (
    <ClassContext value={store}>
      <SchoolContext value={school}>
        <BoardDrag>
          <AwayWatch />
          {staff ? (
            <HostScreen
              liveClass={liveClass}
              name={name}
              stream={stream}
              onEnd={() => finish("left")}
            />
          ) : (
            <LearnerScreen
              liveClass={liveClass}
              onLeave={() => finish("left")}
            />
          )}
        </BoardDrag>
      </SchoolContext>
    </ClassContext>
  );
}

/** Tells the class when this screen has it out of sight. */
function AwayWatch() {
  useAwayWatch();
  return null;
}
