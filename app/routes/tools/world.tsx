/**
 * `/tools/world`: plays a theory street scene in 3D, alone on the page, to
 * check it and to take its still pictures from (`npm run scenes:posters`).
 *
 *   ?scene=<name>     the street scene (default: the first)
 *   &outcome=<id>     one of its outcomes (default: the story)
 *   &t=<seconds>      stand at this moment instead of playing
 *   &tier=low|high    force the phone tier
 *   &live=1           work the runs out in the page (development)
 *
 * `window.worldReady` turns true once the scene is shown.
 * Internal: noindex, outside the tools layout so nothing else is in the shot.
 */
import * as React from "react";
import { useSearchParams } from "react-router";

import { StreetStage } from "~/components/lesson/world3d/street-world";
import { STREET_SCENES } from "~/lib/lesson/street/scenes";
import { streetRun, type StreetScene } from "~/lib/lesson/street/street";
import { streetBucket } from "~/lib/lesson/world/bake-list";
import { loadRuns } from "~/lib/lesson/world/load-runs";

import type { Route } from "./+types/world";

export function meta(_: Route.MetaArgs) {
  return [
    { title: "Scene in 3D | Tools" },
    { name: "robots", content: "noindex" },
  ];
}

export default function WorldTool() {
  const [params] = useSearchParams();
  const names = Object.keys(STREET_SCENES);
  const name = params.get("scene") ?? names[0]!;
  const scene = (STREET_SCENES as Record<string, StreetScene>)[name];
  if (!scene) return <p className="p-6">No street scene “{name}”.</p>;
  return (
    <main className="mx-auto max-w-4xl space-y-3 p-4">
      <React.Suspense fallback={<p>Loading runs…</p>}>
        <Scene name={name} scene={scene} />
      </React.Suspense>
      <nav className="flex flex-wrap gap-2 text-xs">
        {names.map((n) => (
          <a key={n} href={`?scene=${n}`} className="underline">
            {n}
          </a>
        ))}
      </nav>
    </main>
  );
}

function Scene({ name, scene }: { name: string; scene: StreetScene }) {
  React.use(loadRuns(streetBucket(name)));
  const [params] = useSearchParams();
  const outcome = params.get("outcome");
  const at = params.get("t");
  const run = streetRun(name, scene, outcome);
  const [key, setKey] = React.useState(0);
  return (
    <>
      <h1 className="text-lg font-semibold">{name}</h1>
      <p className="text-sm text-muted-foreground">{scene.label}</p>
      <StreetStage
        scene={scene}
        play={{
          run,
          key: `${name}:${outcome}:${key}`,
          startAt: at ? Number(at) : 0,
          paused: at !== null,
          marked: scene.actors.filter((a) => a.mark).map((a) => a.id),
          reveal: true,
        }}
        onClock={() => {
          (window as unknown as { worldReady?: boolean }).worldReady = true;
        }}
      />
      <button
        type="button"
        className="rounded border px-3 py-1 text-sm"
        onClick={() => setKey((k) => k + 1)}
      >
        Play again
      </button>
    </>
  );
}
