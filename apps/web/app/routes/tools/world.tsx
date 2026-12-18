/**
 * `/tools/world`: plays a theory street scene in 3D, alone on the page, to
 * check it and to take its still pictures and films from
 * (`npm run scenes:posters`).
 *
 *   ?scene=<name>     the street scene (default: the first)
 *   &run=<which>      story (default), led (as a prediction plays it),
 *                     tap (the clip a learner taps on), or an outcome
 *   &t=<seconds|end>  stand at this moment instead of playing
 *   &shot=1           the picture alone, filling the window
 *   &tier=low|high    force the phone tier
 *
 * The traffic is played live by the physics, as in a lesson.
 * `window.worldReady` turns true once the scene is shown.
 * Internal: noindex, outside the tools layout so nothing else is in the shot.
 */
import * as React from "react";
import { useSearchParams } from "react-router";

import { StreetStage } from "~/components/lesson/world3d/street-world";
import { useLiveRun } from "~/components/lesson/world3d/use-run";
import { STREET_SCENES } from "~/lib/lesson/street/scenes";
import {
  predictScene,
  streetPlan,
  type StreetScene,
  tapRun,
} from "~/lib/lesson/street/street";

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
  const shot = params.get("shot") === "1";
  if (!scene) return <p className="p-6">No street scene “{name}”.</p>;
  if (shot) {
    return (
      <main className="fixed inset-0 bg-black [&_.scene-frame]:rounded-none [&_.scene-frame]:border-0">
        <React.Suspense fallback={null}>
          <Scene name={name} scene={scene} />
        </React.Suspense>
      </main>
    );
  }
  return (
    <main className="mx-auto max-w-4xl space-y-3 p-4">
      <React.Suspense fallback={<p>Loading…</p>}>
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
  const [params] = useSearchParams();
  const which = params.get("run") ?? "story";
  const at = params.get("t");
  const shot = params.get("shot") === "1";
  const [key, setKey] = React.useState(0);
  const { shown, plan } = React.useMemo(() => {
    if (which === "tap" && scene.hazard) {
      const clip = tapRun(name, scene);
      return { shown: clip.scene, plan: clip.plan };
    }
    if (which === "led") {
      const led = predictScene(name, scene);
      return { shown: led.scene, plan: streetPlan(led.scene, null) };
    }
    const outcome = which === "story" ? null : which;
    return { shown: scene, plan: streetPlan(scene, outcome) };
  }, [name, scene, which]);
  const run = useLiveRun(`${name}:${which}`, () => plan)!;
  const end = at === "end";
  const stage = (
    <StreetStage
      scene={shown}
      play={{
        run,
        // An outcome's own signals (`signalsFor`) show with it.
        outcome:
          which === "story" || which === "led" || which === "tap"
            ? null
            : which,
        key: `${name}:${which}:${key}`,
        startAt: at && !end ? Number(at) : 0,
        paused: at !== null && !end,
        finished: end,
        quiet: shot,
        marked: shot ? [] : scene.actors.filter((a) => a.mark).map((a) => a.id),
        reveal: which !== "tap",
        sightFrom: which === "tap" ? 0 : undefined,
      }}
      onReady={() => {
        (window as Window & { worldReady?: boolean }).worldReady = true;
      }}
    />
  );
  if (shot) return stage;
  return (
    <>
      <h1 className="text-lg font-semibold">{name}</h1>
      <p className="text-sm text-muted-foreground">{scene.label}</p>
      {stage}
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
