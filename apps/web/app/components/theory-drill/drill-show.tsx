/**
 * What a drill question shows (`DrillQuestion.show`, `showAnswer`), side by
 * side: a sign from our chart, a traffic light, a painted line, an arm
 * signal, a still of the board, or a sound to play again.
 *
 * A sign is a plain picture here, never the lessons' tappable `SignArt`:
 * its spoken name would give the answer away. The light is the loader's
 * `TrafficSignal`, not the lessons' `LightArt`, which lives with a 3D scene
 * the drill has no need to load. A sound with the voice off, or not
 * recorded yet, is its caption.
 */
import { TrafficSignal } from "@workspace/ui/components/brand/traffic-loader";
import { Icon } from "@workspace/ui/components/icons/icon";
import { SoundIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { Skeleton } from "@workspace/ui/components/ui/skeleton";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import { SignImage } from "~/components/brand/sign-image";
import { LineArt } from "~/components/lesson/kit/line-art";
import {
  DRILL_SOUND_CAPTION,
  type DrillArm,
  type DrillShow,
  drillSoundSrc,
} from "~/data/theory-drill";
import { parseLamps, signalOf, SIGNALS } from "~/lib/lesson/lights";
import { signPageBySlug } from "~/lib/road-sign-pages";

/** Who gives each arm signal, never what it means (that is the answer). */
const ARM_ALT: Record<DrillArm, string> = {
  "officer-stop-front": "A traffic officer facing you, one arm raised",
  "officer-stop-behind":
    "A traffic officer with their back to you, one arm raised",
  "officer-stop-both": "A traffic officer side on, both arms out",
  "officer-come-on": "A traffic officer facing you, one hand moving",
  "marshal-ready": "A crossing marshal at the kerb holding a STOP sign",
  "marshal-all-stop": "A crossing marshal in the road holding a STOP sign",
  "driver-slowing": "The driver ahead with an arm out of the window, moving",
  "driver-right": "The driver ahead with an arm out of the window",
  "driver-left": "The driver ahead with an arm out of the window, moving",
};

/** The 3D stage (three, R3F) loads only when an arm card shows. */
const ArmSignalStage = React.lazy(() => import("./arm-signal-stage"));

/** An arm signal, given live by a 3D person; a skeleton until they stand. */
function ArmSignal({ picture }: { picture: DrillArm }) {
  const [ready, setReady] = React.useState(false);
  const done = React.useCallback(() => setReady(true), []);
  return (
    <div
      role="img"
      aria-label={ARM_ALT[picture]}
      className="relative aspect-[4/3] w-full max-w-80 overflow-hidden rounded-soft bg-paper-2"
    >
      <React.Suspense fallback={null}>
        <ArmSignalStage key={picture} picture={picture} onReady={done} />
      </React.Suspense>
      {ready ? null : <Skeleton className="absolute inset-0 rounded-soft" />}
    </div>
  );
}

export function DrillShowRow({
  items,
  soundOn,
  onPlaySound,
  className,
}: {
  items: readonly DrillShow[];
  soundOn: boolean;
  onPlaySound: () => void;
  className?: string;
}) {
  if (items.length === 0) return null;
  return (
    <div
      className={cn("flex flex-wrap items-center gap-4", className)}
      data-drill-show
    >
      {items.map((item, i) => (
        <ShowItem
          key={i}
          item={item}
          soundOn={soundOn}
          onPlaySound={onPlaySound}
        />
      ))}
    </div>
  );
}

function ShowItem({
  item,
  soundOn,
  onPlaySound,
}: {
  item: DrillShow;
  soundOn: boolean;
  onPlaySound: () => void;
}) {
  switch (item.kind) {
    case "sign": {
      const sign = signPageBySlug(item.slug);
      if (!sign) return null;
      // Named only as "a road sign": its name is the answer.
      return (
        <SignImage
          sign={sign}
          label="A road sign"
          className="aspect-square w-28 rounded-soft"
        />
      );
    }
    case "light": {
      const lamps = parseLamps(item.lamps);
      const signal = signalOf(lamps);
      return (
        <span
          role="img"
          aria-label={
            lamps.length === 0
              ? "A traffic light, every lamp dark"
              : `A traffic light: ${signal ? SIGNALS[signal].name.toLowerCase() : lamps.join(" and ")}`
          }
          className="inline-block h-32"
        >
          <TrafficSignal lit={lamps} className="h-full w-auto" />
        </span>
      );
    }
    case "line":
      return <LineArt kind={item.line} label="A line painted on the road" />;
    case "arm":
      return <ArmSignal picture={item.picture} />;
    case "board":
      return (
        <img
          src={`/assets/theory-drill/stills/${item.still}.webp`}
          alt="The Model Town Board from above"
          width={320}
          height={240}
          className="w-full max-w-80 rounded-soft"
        />
      );
    case "sound":
      return soundOn && drillSoundSrc(item.clip) ? (
        <Button
          variant="paper"
          size="sm"
          className="rounded-full"
          onClick={onPlaySound}
        >
          <Icon icon={SoundIcon} size={16} />
          Play again
        </Button>
      ) : (
        <span className="inline-flex items-center gap-2 rounded-full bg-paper-2 px-3 py-1.5 text-[14px] font-semibold text-ink-2">
          <Icon icon={SoundIcon} size={16} />
          {DRILL_SOUND_CAPTION[item.clip]}
        </span>
      );
  }
}
