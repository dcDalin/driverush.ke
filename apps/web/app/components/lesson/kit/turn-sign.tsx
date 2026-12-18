/**
 * `<TurnSign>`: the real sign in 3D, to turn round with a finger. The 3D
 * trainer's own model (`sign3DModelSrc`, a GLB of 30 to 45 KB) on its post,
 * turning slowly until the learner takes hold of it; its name is said as it
 * appears (lesson sound on), and what it tells you sits under it.
 *
 *     <TurnSign id="stop-3d" slug="stop">
 *       Turn the STOP sign round. Even from behind, its eight sides say what it is.
 *     </TurnSign>
 *
 * Only signs with a model (`lessons:check`). The 3D view loads only while
 * the block is the one in play, and leaves when it is done, so a lesson
 * never keeps a second canvas running beside its scenes (`docs/3d.md`):
 * before and after, the chart's flat picture stands in, with a button to
 * turn it again. Not scored: done when the learner says so.
 */
import "./sign-sound.css";

import { Icon } from "@workspace/ui/components/icons/icon";
import { RotateIcon, SoundIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import * as React from "react";

import { Sign3DViewer } from "~/components/brand/sign-3d-viewer";
import { SignImage } from "~/components/brand/sign-image";
import { sign3DModelSrc, signPageBySlug } from "~/lib/road-sign-pages";
import { warmVoice } from "~/lib/sounds";

import { feel } from "../feel";
import { useBlock } from "../lesson-runtime";
import { Prompt } from "./parts";
import { useBlockVoice, useSpeaking } from "./sign-voice";

export function TurnSign({
  slug,
  children,
}: {
  id: string;
  /** The sign's page slug; it must have a 3D model. */
  slug: string;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const { active, result, complete, setFooter, sound } = block;
  const sign = signPageBySlug(slug);
  const model = sign ? sign3DModelSrc(sign) : undefined;
  const speaking = useSpeaking(sign?.audioSrc);
  // Turned again after it was done: the learner asked for the 3D back.
  const [again, setAgain] = React.useState(false);
  // Its own voice: hushed when the lesson moves on before the name ends.
  const voice = useBlockVoice(active || again);
  const live =
    Boolean(model) && !block.preview && (again || (active && !result));
  const said = React.useRef(false);

  React.useEffect(() => {
    if (sound) warmVoice(sign?.audioSrc);
  }, [sound, sign?.audioSrc]);

  const onModelReady = React.useCallback(() => {
    if (said.current || !sound || !sign?.audioSrc) return;
    said.current = true;
    voice.say(sign.audioSrc);
  }, [sound, sign?.audioSrc, voice]);

  React.useEffect(() => {
    if (!active || result || !sign) return;
    setFooter({
      tone: "neutral",
      message: "Drag it round. Look at the back too.",
      primary: {
        label: "Done",
        onClick: () => {
          feel("tap", sound);
          complete(
            { score: 100, tries: 0, revealed: false },
            { tone: "neutral", title: sign.name },
          );
        },
      },
    });
  }, [active, result, sign, sound, complete, setFooter]);

  if (!sign) return null;
  return (
    <div className="flex flex-col gap-4">
      {children ? <Prompt>{children}</Prompt> : null}
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border-2 border-line bg-tile lip-tile">
        {live ? (
          <Sign3DViewer
            modelSrc={model}
            onModelReady={onModelReady}
            autoRotate
            interactive
            zoomable={false}
            yaw={-30}
            loaderLabel={`Bringing the ${sign.name.toLowerCase()} sign`}
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-4">
            <SignImage
              sign={sign}
              label={sign.name}
              className="aspect-square w-32 rounded-soft"
            />
            {model && !block.preview && result ? (
              <Button
                type="button"
                variant="paper"
                size="sm"
                onClick={() => setAgain(true)}
              >
                <Icon icon={RotateIcon} size={14} /> Turn it again
              </Button>
            ) : null}
          </div>
        )}
      </div>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="lt-heading m-0">{sign.name}</p>
          {sign.detail || sign.note ? (
            <p className="lt-text m-0 leading-snug text-ink-2">
              {sign.detail || sign.note}
            </p>
          ) : null}
        </div>
        {sound && sign.audioSrc ? (
          <Button
            type="button"
            variant="paper"
            size="sm"
            className="shrink-0"
            data-speaking={speaking || undefined}
            aria-label={`Hear ${sign.name}`}
            onClick={() => voice.say(sign.audioSrc)}
          >
            <Icon icon={SoundIcon} size={14} />
            {speaking ? "Saying it…" : "Hear it"}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
