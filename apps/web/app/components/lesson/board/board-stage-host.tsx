/**
 * The real 3D Model Town Board inside a lesson (owner, 2026-12-04: "we want
 * 3d model town board", never the flat top-down board everyone else has).
 * It is the game's own table (`BoardViewer`, in Learn mode: no task, no
 * joystick), scripted through the game's stage (`stage.ts`): the camera
 * flies to a part of the board, routes are painted on it, a car plays a
 * route back, pins stand on it to tap.
 *
 * The table can be drawn once per page (the stage, the camera and the
 * drive are the module's own), and a phone allows only a few drawing
 * surfaces, so a lesson has ONE table: this host keeps it, and each board
 * block on screen claims it (`useBoardSlot`). The table's canvas is moved
 * into the claiming block's slot, a plain DOM move, so React keeps it
 * mounted and nothing loads twice. A block the learner has moved past keeps
 * its slot empty; going Back to it claims the table again.
 */
import { BOARD_CARS } from "@workspace/board-core/cars";
import * as React from "react";
import { createPortal } from "react-dom";

import { BoardViewer } from "~/components/board/board-viewer";
import { resetDirector } from "~/lib/board/director";
import { cam, setMarks, useStage } from "~/lib/board/stage";

type Host = {
  /** Put the table in this slot (the active block's), ready to be scripted. */
  claim: (slot: HTMLElement) => void;
  /** The table is drawn and on screen. */
  painted: boolean;
  /** This device cannot draw the board. */
  unsupported: boolean;
  /**
   * True the first time it is asked in this lesson, for each `key`: the
   * opening sweep of the classroom and the turn round the school's car are
   * once a lesson (as theory's livery intro, owner 2026-12-04).
   */
  once: (key: string) => boolean;
};

const HostContext = React.createContext<Host | null>(null);

/** The board course's lessons wrap their player in this. */
export function BoardStageHost({
  warm,
  children,
}: {
  /** The lesson uses the board: start loading the table at once. */
  warm: boolean;
  children: React.ReactNode;
}) {
  const [holder] = React.useState(() =>
    typeof document === "undefined" ? null : makeHolder(),
  );
  const [wanted, setWanted] = React.useState(warm);
  const [painted, setPainted] = React.useState(false);
  const [unsupported, setUnsupported] = React.useState(false);
  // The table goes into its holder only once the page is mounted: the
  // server draws none, so drawing it while the page hydrates made React
  // throw that part of the page away and build it again.
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);

  const claim = React.useCallback(
    (slot: HTMLElement) => {
      if (!holder) return;
      setWanted(true);
      if (holder.parentElement !== slot) slot.appendChild(holder);
      // A lesson's table has no panel over it: the camera frames what it is
      // told to in the whole slot, and nothing from the last block stays.
      cam.lift = 0;
      cam.side = 0;
      setMarks([]);
      useStage.getState().clear();
    },
    [holder],
  );

  // Leaving the lesson: the stage and the camera are the game's too, so they
  // are left clean.
  React.useEffect(
    () => () => {
      setMarks([]);
      useStage.getState().clear();
      resetDirector();
    },
    [],
  );

  const seen = React.useRef(new Set<string>());
  const once = React.useCallback((key: string) => {
    if (seen.current.has(key)) return false;
    seen.current.add(key);
    return true;
  }, []);

  const host = React.useMemo(
    () => ({ claim, painted, unsupported, once }),
    [claim, painted, unsupported, once],
  );
  return (
    <HostContext value={host}>
      {children}
      {holder && wanted && mounted
        ? createPortal(
            <BoardViewer
              challenge={null}
              driving={false}
              attempt={0}
              quality="auto"
              seat="south"
              car={BOARD_CARS[0].id}
              learning
              onUnsupported={() => setUnsupported(true)}
              onPainted={() => setPainted(true)}
              className="absolute inset-0"
            />,
            holder,
          )
        : null}
    </HostContext>
  );
}

function makeHolder() {
  const div = document.createElement("div");
  div.className = "board-stage absolute inset-0";
  return div;
}

/**
 * What a block's script knows as it takes the table: whether the table is
 * drawn yet (the script runs again once it is, so an opening shot starts
 * where it is seen), and the lesson's once-only moments.
 */
export type TableNow = {
  painted: boolean;
  once: (key: string) => boolean;
};

/**
 * A board block's place for the table. When the block's step comes on
 * screen (the live step, or a finished one looked at again) it takes the
 * table, and `onClaim` scripts it. `holds()` says whether the table is
 * still here, for scripting it again as the block changes.
 */
export function useBoardSlot(onClaim: (table: TableNow) => void) {
  const host = React.useContext(HostContext);
  const slot = React.useRef<HTMLDivElement>(null);
  const script = React.useRef(onClaim);
  React.useLayoutEffect(() => {
    script.current = onClaim;
  });
  React.useEffect(() => {
    const el = slot.current;
    if (!host || !el) return;
    // One step on screen at a time: the others are `hidden`.
    const step = el.closest("[data-block]");
    let shown = false;
    let frame = 0;
    const check = () => {
      const now = !step?.hasAttribute("hidden");
      if (now && !shown) {
        host.claim(el);
        // A frame later, so the camera knows the slot's shape first.
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() =>
          script.current({ painted: host.painted, once: host.once }),
        );
      }
      shown = now;
    };
    check();
    const watch = step ? new MutationObserver(check) : null;
    watch?.observe(step!, { attributes: true, attributeFilter: ["hidden"] });
    return () => {
      watch?.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [host]);
  const holds = React.useCallback(
    () =>
      Boolean(slot.current?.querySelector(":scope > .board-stage") ?? false),
    [],
  );
  return {
    slot,
    holds,
    /** A lesson outside the board course has no table to give. */
    hosted: host !== null,
    painted: host?.painted ?? false,
    unsupported: host?.unsupported ?? false,
  };
}
