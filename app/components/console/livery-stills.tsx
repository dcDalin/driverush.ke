/**
 * "Board pictures" for one livery, in the console (owner, 2026-12-04): the
 * real 3D table, photographed in this browser in the livery's paint, the
 * picture the site shows for the board (`board-stills.ts`). It draws the
 * board's cover scene right here (`board-cover-scene.tsx`, shrunk to fit;
 * the site is never framed), in the livery's paint, and takes the picture
 * once the table has settled; the staff member sees the still and the
 * social card, takes it again if they like, and saves. Opened straight after
 * a livery is uploaded (`auto`), it saves on its own: a new school's
 * pictures are made with its livery.
 */
import * as React from "react";
import { createPortal } from "react-dom";
import { useFetcher } from "react-router";

import { Icon } from "~/components/brand/icon";
import { RefreshIcon, WarningIcon } from "~/components/brand/icons";
import {
  Alert,
  AlertBody,
  AlertDescription,
  AlertTitle,
} from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import { Spinner } from "~/components/ui/spinner";
import { useLiveryPreview } from "~/lib/board/livery-preview";
import { previewSchool } from "~/lib/board/school-catalog";
import {
  type BoardStills,
  CARD,
  makeStills,
  photographBoard,
  uploadStills,
} from "~/lib/console/board-stills";

const BoardCoverScene = React.lazy(
  () => import("~/components/board/board-cover-scene"),
);

/** After the table's first frame: time for the wraps and banners to arrive. */
const SETTLE_MS = 4500;
/** Longest a picture is waited for before the console says so. */
const MOST_WAIT_MS = 90_000;

type Stage =
  | { kind: "drawing" }
  | { kind: "taken"; stills: BoardStills; urls: { poster: string; og: string } }
  | {
      kind: "saving";
      stills: BoardStills;
      urls: { poster: string; og: string };
    }
  | { kind: "saved"; urls: { poster: string; og: string } }
  | { kind: "failed"; message: string };

export function LiveryStills({
  schoolId,
  liveryId,
  action,
  auto,
  onBusy,
}: {
  schoolId: string;
  liveryId: string;
  /** Where the paths are posted: the modal's own route. */
  action: string;
  /** Save as soon as the picture is taken (just after an upload). */
  auto: boolean;
  /** A picture is being taken or saved: the modal waits. */
  onBusy: (busy: boolean) => void;
}) {
  const scene = React.useRef<HTMLDivElement>(null);
  const [take, setTake] = React.useState(0);
  const [drawn, setDrawn] = React.useState(false);
  const [stage, setStage] = React.useState<Stage>({ kind: "drawing" });
  const preview = useLiveryPreview(liveryId);
  // Closed: the draft is no longer the tab's school (the console's other
  // pages, and the next livery, start from the real list).
  React.useEffect(() => () => previewSchool(null), []);
  const fetcher = useFetcher<{ ok: boolean }>({
    key: `livery-stills:${liveryId}`,
  });

  // A livery the board cannot load for this session.
  React.useEffect(() => {
    if (preview.state === "refused") {
      setStage({
        kind: "failed",
        message: "The board could not load this livery for you.",
      });
    }
  }, [preview.state]);

  // Each take: once drawn and settled, photograph the table and make the
  // three stills; too long, and say so.
  React.useEffect(() => {
    setStage({ kind: "drawing" });
    let alive = true;
    const late = window.setTimeout(() => {
      if (alive)
        setStage({
          kind: "failed",
          message:
            "The board took too long to draw. Keep this tab in front and take it again.",
        });
    }, MOST_WAIT_MS);
    return () => {
      alive = false;
      window.clearTimeout(late);
    };
  }, [take]);
  React.useEffect(() => {
    if (!drawn) return;
    let alive = true;
    const t = window.setTimeout(() => {
      void (async () => {
        try {
          const photo = photographBoard(scene.current!);
          const stills = await makeStills(photo);
          const urls = {
            poster: URL.createObjectURL(stills.poster.blob),
            og: URL.createObjectURL(stills.og.blob),
          };
          if (alive) setStage({ kind: "taken", stills, urls });
        } catch (error) {
          if (!alive) return;
          setStage({
            kind: "failed",
            message:
              error instanceof Error ? error.message : "The picture failed.",
          });
        }
      })();
    }, SETTLE_MS);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, [drawn, take]);

  const busy = stage.kind === "drawing" || stage.kind === "saving";
  React.useEffect(() => onBusy(busy), [busy, onBusy]);

  const save = React.useCallback(
    async (stills: BoardStills, urls: { poster: string; og: string }) => {
      setStage({ kind: "saving", stills, urls });
      try {
        const { getSupabaseBrowserClient } =
          await import("~/database/supabase/browser");
        const paths = await uploadStills(
          getSupabaseBrowserClient(),
          schoolId,
          stills,
        );
        await fetcher.submit(
          { intent: "save-livery-stills", liveryId, ...paths },
          { method: "POST", action },
        );
      } catch (error) {
        setStage({
          kind: "failed",
          message:
            error instanceof Error
              ? `The pictures were not saved: ${error.message}`
              : "The pictures were not saved.",
        });
      }
    },
    [schoolId, liveryId, action, fetcher],
  );

  // Just after an upload: saved as soon as taken.
  const autoSaved = React.useRef(false);
  React.useEffect(() => {
    if (!auto || autoSaved.current || stage.kind !== "taken") return;
    autoSaved.current = true;
    void save(stage.stills, stage.urls);
  }, [auto, stage, save]);

  // Saved: say so, and keep showing what was saved.
  React.useEffect(() => {
    if (fetcher.state !== "idle" || !fetcher.data) return;
    setStage((was) =>
      was.kind === "saving"
        ? fetcher.data?.ok
          ? { kind: "saved", urls: was.urls }
          : { kind: "taken", stills: was.stills, urls: was.urls }
        : was,
    );
  }, [fetcher.state, fetcher.data]);

  const shown =
    stage.kind === "taken" || stage.kind === "saving" || stage.kind === "saved"
      ? stage.urls
      : null;

  return (
    <div className="flex flex-col gap-4">
      {/* The board card at work, shrunk to fit; the still once taken. */}
      <div
        className="relative w-full overflow-hidden rounded-2xl border border-line bg-game"
        style={{ aspectRatio: `${CARD.width} / ${CARD.height}` }}
      >
        {/* The table itself, drawn at its full size beside the page (the
            canvas sizes itself from its box: shrunk, the picture would be
            too), and photographed there. */}
        {preview.state === "ready" && typeof document !== "undefined"
          ? createPortal(
              <div
                ref={scene}
                aria-hidden
                className="pointer-events-none fixed top-0 -left-[20000px]"
                style={{ width: CARD.width, height: CARD.height }}
              >
                <React.Suspense fallback={null}>
                  <BoardCoverScene
                    key={take}
                    pixelRatio={2}
                    onDrawn={() => setDrawn(true)}
                  />
                </React.Suspense>
              </div>,
              document.body,
            )
          : null}
        {shown ? (
          <img
            src={shown.poster}
            alt="The board still, taken"
            className="absolute inset-0 size-full object-cover"
          />
        ) : null}
        {stage.kind === "drawing" ? (
          <p className="absolute inset-x-0 bottom-3 m-0 flex justify-center">
            <span className="flex items-center gap-2 rounded-full bg-ink/85 px-3 py-1.5 text-[13px] font-semibold text-paper">
              <Spinner className="size-4" />
              Drawing the board in this livery
            </span>
          </p>
        ) : null}
      </div>

      {shown ? (
        <figure className="m-0 flex flex-col gap-1.5">
          <img
            src={shown.og}
            alt="The school's board card for sharing, taken"
            className="w-full rounded-xl border border-line"
          />
          <figcaption className="text-[13px] text-ink-3">
            The card a link to the board shows when it is shared.
          </figcaption>
        </figure>
      ) : null}

      {stage.kind === "failed" ? (
        <Alert variant="error" icon={WarningIcon}>
          <AlertBody>
            <AlertTitle>No pictures yet</AlertTitle>
            <AlertDescription>{stage.message}</AlertDescription>
          </AlertBody>
        </Alert>
      ) : null}
      {stage.kind === "saved" ? (
        <p className="m-0 text-[14px] font-semibold text-success-strong">
          Saved on this livery. The site shows them once it is live.
        </p>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2 [&_[data-slot=button]]:rounded-full">
        <Button
          type="button"
          variant="ghost"
          disabled={busy}
          onClick={() => {
            setDrawn(false);
            setTake((n) => n + 1);
          }}
        >
          <Icon icon={RefreshIcon} size={16} />
          Take again
        </Button>
        <Button
          type="button"
          variant="rush"
          disabled={stage.kind !== "taken"}
          onClick={() =>
            stage.kind === "taken" && void save(stage.stills, stage.urls)
          }
        >
          {stage.kind === "saving" ? <Spinner className="size-4" /> : null}
          {stage.kind === "saved" ? "Saved" : "Save pictures"}
        </Button>
      </div>
    </div>
  );
}
