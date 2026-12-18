/**
 * `/tools/shots`: the board's shot editor (development and staff). Place a
 * camera on the real table with handles, scrub a shot's timeline, look
 * through it with the board's own glides, and save shots by name to
 * `app/lib/board/shots.gen.json`, which the director reads (`placedShot`).
 * A director shot (the opening sweep, the hero, the diorama...) can be
 * scrubbed too, and taken as keys to start from.
 */
import { BOUNDS } from "@workspace/board-core/full-board";
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  CopyIcon,
  DeleteIcon,
  PlayIcon,
  PlusIcon,
  SaveIcon,
} from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { Input } from "@workspace/ui/components/ui/input";
import { Label } from "@workspace/ui/components/ui/label";
import * as React from "react";
import { useFetcher } from "react-router";
import { toast } from "sonner";

import { SelectRow, SliderRow } from "~/components/brand/setting-controls";
import {
  type CameraPose,
  chase,
  diorama,
  establish,
  hero,
  type PlacedShots,
  poseOfKeys,
  roundabout,
  type Shot,
  type ShotKey,
  showcase,
} from "~/lib/board/director";
import {
  canWriteShots,
  readShots,
  writeShots,
} from "~/lib/board/shots-data.server";

import type { Route } from "./+types/shots";

const ShotEditorCanvas = React.lazy(
  () => import("~/components/board/shot-editor"),
);

export function meta(_: Route.MetaArgs) {
  return [
    { title: "Shot editor · DriveRush Tools" },
    { name: "robots", content: "noindex,nofollow" },
  ];
}

export function loader(_: Route.LoaderArgs) {
  return { shots: readShots(), canSave: canWriteShots() };
}

export async function action({ request }: Route.ActionArgs) {
  if (!canWriteShots()) {
    throw new Response("Writes are disabled outside development.", {
      status: 403,
    });
  }
  const form = await request.formData();
  let parsed: unknown;
  try {
    parsed = JSON.parse(String(form.get("data") ?? ""));
  } catch {
    throw new Response("Payload was not valid JSON.", { status: 422 });
  }
  return { ok: true as const, shots: writeShots(parsed) };
}

const CENTRE = {
  x: (BOUNDS.x0 + BOUNDS.x1) / 2,
  z: (BOUNDS.z0 + BOUNDS.z1) / 2,
};
/** Where the car stands for shots that follow it: on the road in, facing the ring. */
const CAR = { x: -12, z: 40, heading: 0 };
const BOARD_BOX = { x0: -40, x1: 40, z0: -40, z1: 40 };

/** The director's shots, to scrub and take keys from. */
const DIRECTOR: Record<string, { shot: () => Shot; length: number }> = {
  establish: { shot: () => establish(BOARD_BOX), length: 3.8 },
  showcase: { shot: () => showcase(null), length: 5.2 },
  chase: { shot: chase, length: 4 },
  roundabout: { shot: () => roundabout(), length: 8 },
  hero: { shot: () => hero(), length: 4 },
  diorama: { shot: () => diorama(), length: 2 },
};

const round = (n: number) => Math.round(n * 100) / 100;
const roundPose = (pose: CameraPose): CameraPose => ({
  at: [round(pose.at[0]), round(pose.at[1]), round(pose.at[2])],
  aim: [round(pose.aim[0]), round(pose.aim[1]), round(pose.aim[2])],
  fov: round(pose.fov),
});

export default function ShotsTool({ loaderData }: Route.ComponentProps) {
  const save = useFetcher<typeof action>();
  const [shots, setShots] = React.useState<PlacedShots>(loaderData.shots);
  const names = Object.keys(shots.shots);
  const [name, setName] = React.useState(names[0] ?? "new-shot");
  const [source, setSource] = React.useState<string>("placed");
  const [t, setT] = React.useState(0);
  const [preview, setPreview] = React.useState(false);
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);

  const keys: ShotKey[] = shots.shots[name]?.keys ?? [];
  const director = DIRECTOR[source];
  const length = director
    ? director.length
    : Math.max(4, keys[keys.length - 1]?.t ?? 0);
  const scene = { car: CAR, centre: CENTRE, aspect: 0.6 };
  const pose: CameraPose = director
    ? director.shot().move(scene, t)
    : keys.length
      ? poseOfKeys(keys, t)
      : {
          at: [CENTRE.x, 120, CENTRE.z + 150],
          aim: [CENTRE.x, 0, CENTRE.z],
          fov: 38,
        };

  const setKeys = (next: ShotKey[]) =>
    setShots((had) => ({
      shots: {
        ...had.shots,
        [name]: { keys: [...next].sort((a, b) => a.t - b.t) },
      },
    }));
  /** The rig was moved: the key at this time, made or changed. */
  const moved = (next: CameraPose) => {
    if (director) return;
    const rest = keys.filter((key) => Math.abs(key.t - t) > 0.01);
    setKeys([...rest, { t: round(t), ...roundPose(next) }]);
  };

  // Previewing plays the timeline through the board's glides.
  React.useEffect(() => {
    if (!preview) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      setT((was) => {
        const next = was + (now - last) / 1000;
        if (next > length) {
          setPreview(false);
          return length;
        }
        return next;
      });
      last = now;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [preview, length]);

  const json = JSON.stringify(shots, null, 2);

  return (
    <main className="mx-auto grid max-w-6xl gap-6 p-4 lg:grid-cols-[1fr_20rem]">
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-md border border-line bg-[#4f4c47]">
        {mounted && (
          <React.Suspense fallback={null}>
            <ShotEditorCanvas
              pose={pose}
              onMove={moved}
              preview={preview}
              car={CAR}
            />
          </React.Suspense>
        )}
      </div>
      <aside className="space-y-4">
        <h1 className="m-0 font-display text-2xl font-bold">Shot editor</h1>
        <SelectRow
          label="Shot"
          value={source}
          options={[
            { value: "placed", label: "Placed by hand" },
            ...Object.keys(DIRECTOR).map((key) => ({
              value: key,
              label: `Director: ${key}`,
            })),
          ]}
          onValueChange={(value) => {
            setSource(value);
            setT(0);
          }}
        />
        {source === "placed" && (
          <div className="space-y-1.5">
            <Label htmlFor="shot-name">Name</Label>
            <Input
              id="shot-name"
              value={name}
              onChange={(event) => setName(event.target.value.trim())}
              list="shot-names"
            />
            <datalist id="shot-names">
              {names.map((one) => (
                <option key={one} value={one} />
              ))}
            </datalist>
          </div>
        )}
        <SliderRow
          label="Time"
          value={round(t)}
          min={0}
          max={round(length)}
          step={0.05}
          unit="s"
          onValueChange={setT}
        />
        <p className="m-0 text-[13px] text-ink-2">
          Drag the big handles to place the camera, the small ones to place what
          it looks at. A move sets the key at this time.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="paper" onClick={() => setPreview((on) => !on)}>
            <Icon icon={PlayIcon} size={16} />
            {preview ? "Stop" : "Preview"}
          </Button>
          {director ? (
            <Button
              variant="paper"
              onClick={() => {
                // The director's shot, sampled every half second, as keys.
                const sampled: ShotKey[] = [];
                for (let at = 0; at <= director.length + 1e-6; at += 0.5) {
                  sampled.push({
                    t: round(at),
                    ...roundPose(director.shot().move(scene, at)),
                  });
                }
                setSource("placed");
                setName(`${source}-copy`);
                setShots((had) => ({
                  shots: {
                    ...had.shots,
                    [`${source}-copy`]: { keys: sampled },
                  },
                }));
              }}
            >
              <Icon icon={PlusIcon} size={16} />
              Take as keys
            </Button>
          ) : (
            <Button
              variant="paper"
              onClick={() =>
                setKeys([...keys, { t: round(t), ...roundPose(pose) }])
              }
            >
              <Icon icon={PlusIcon} size={16} />
              Key here
            </Button>
          )}
          {!director && keys.length > 0 && (
            <Button
              variant="paper"
              onClick={() =>
                setKeys(keys.filter((key) => Math.abs(key.t - t) > 0.01))
              }
            >
              <Icon icon={DeleteIcon} size={16} />
              Drop key
            </Button>
          )}
        </div>
        <ul className="m-0 list-none space-y-1 p-0 font-mono text-[12px]">
          {keys.map((key) => (
            <li key={key.t}>
              <button
                type="button"
                className="underline"
                onClick={() => setT(key.t)}
              >
                {key.t.toFixed(2)} s
              </button>{" "}
              at {key.at.join(", ")}
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="rush"
            disabled={!loaderData.canSave || save.state !== "idle"}
            onClick={() => save.submit({ data: json }, { method: "post" })}
          >
            <Icon icon={SaveIcon} size={16} />
            Save shots.gen.json
          </Button>
          <Button
            variant="paper"
            onClick={() => {
              void navigator.clipboard
                .writeText(json)
                .then(() => toast.success("Shots copied"));
            }}
          >
            <Icon icon={CopyIcon} size={16} />
            Copy JSON
          </Button>
        </div>
        {!loaderData.canSave && (
          <p className="m-0 text-[13px] text-ink-2">
            Saving writes a file, so it works on the dev server only. Copy the
            JSON into app/lib/board/shots.gen.json instead.
          </p>
        )}
      </aside>
    </main>
  );
}
