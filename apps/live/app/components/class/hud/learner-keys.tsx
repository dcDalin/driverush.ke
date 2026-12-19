/**
 * A learner's own keys at the right of the console: a hand, the wheel
 * (asking, waiting in line, driving), the microphone once the instructor
 * allows it, a signal, which view to follow, the class's sound and saving
 * data.
 */
import { queuePlace } from "@workspace/live-protocol/room";
import {
  CarIcon,
  GridIcon,
  HandIcon,
  MicIcon,
  MicOffIcon,
  MuteIcon,
  PointerIcon,
  SoundIcon,
  StarIcon,
  VideoIcon,
  VideoOffIcon,
} from "@workspace/ui/components/icons/icons";

import { type Follow, useClass } from "~/lib/class/store";

import { ReactionPicker } from "../reactions";
import { CommandKey, KeyFace } from "./command-key";

const VIEWS: {
  value: Follow;
  label: string;
  icon: typeof CarIcon;
  help: string;
}[] = [
  {
    value: "instructor",
    label: "Instructor",
    icon: PointerIcon,
    help: "Your view goes where the instructor looks.",
  },
  {
    value: "car",
    label: "The car",
    icon: CarIcon,
    help: "Your view rides behind the school car.",
  },
  {
    value: "free",
    label: "My own",
    icon: GridIcon,
    help: "Look round the board yourself: drag, scroll, pinch.",
  },
];

export function LearnerKeys() {
  const me = useClass((s) => s.room.people[s.me]);
  const place = useClass((s) => queuePlace(s.room.people, s.me));
  const holder = useClass((s) => s.room.control.holder);
  const myId = useClass((s) => s.me);
  const live = useClass((s) => s.room.status === "live");
  const sound = useClass((s) => s.sound);
  const dataSaver = useClass((s) => s.dataSaver);
  const follow = useClass((s) => s.follow);
  const hasCar = useClass((s) => Boolean(s.room.car || s.localCar));
  const send = useClass((s) => s.send);
  const setSound = useClass((s) => s.setSound);
  const setDataSaver = useClass((s) => s.setDataSaver);
  const setFollow = useClass((s) => s.setFollow);
  const driving = holder === myId;
  const hand = Boolean(me?.hand);

  return (
    <div
      role="toolbar"
      aria-label="Class controls"
      className="flex flex-col gap-1.5"
    >
      <div className="flex gap-1.5">
        <CommandKey
          icon={HandIcon}
          label={hand ? "Hand up" : "Hand"}
          help={
            hand
              ? "The instructor sees your hand. Click to lower it."
              : "Raise your hand to ask something."
          }
          active={hand}
          disabled={!live}
          onClick={() => send({ type: hand ? "hand.lower" : "hand.raise" })}
        />
        {driving ? (
          <CommandKey
            icon={CarIcon}
            label="Driving"
            help="Your turn at the wheel. Click to hand it back."
            active
            onClick={() => send({ type: "control.release" })}
          />
        ) : place !== null ? (
          <CommandKey
            icon={CarIcon}
            label={place === 1 ? "Next up" : `No. ${place}`}
            help={`Number ${place} in line to drive. Click to leave the line.`}
            active
            onClick={() => send({ type: "control.cancel" })}
          />
        ) : (
          <CommandKey
            icon={CarIcon}
            label="Ask to drive"
            help="Join the line for the wheel. The instructor says when."
            disabled={!live}
            onClick={() => send({ type: "control.ask" })}
          />
        )}
        {me?.perms.speak ? (
          <CommandKey
            icon={me.mic ? MicIcon : MicOffIcon}
            label={me.mic ? "Mute" : "Unmute"}
            help="The instructor let you talk to the class."
            active={me.mic}
            onClick={() => send({ type: "mic", on: !me.mic })}
          />
        ) : null}
        <ReactionPicker dark>
          <KeyFace icon={StarIcon} label="Signal" />
        </ReactionPicker>
        <CommandKey
          icon={sound ? SoundIcon : MuteIcon}
          label={sound ? "Sound" : "Muted"}
          help="The class's sound on this screen."
          active={!sound}
          onClick={() => setSound(!sound)}
        />
      </div>
      <div className="flex gap-1.5" role="group" aria-label="Your view">
        {VIEWS.map((v) => (
          <CommandKey
            key={v.value}
            icon={v.icon}
            label={v.label}
            help={v.help}
            active={follow === v.value}
            disabled={v.value === "car" && !hasCar}
            onClick={() => setFollow(v.value)}
          />
        ))}
        <CommandKey
          icon={dataSaver ? VideoOffIcon : VideoIcon}
          label="Save data"
          help="No video: the board and the voice only."
          active={dataSaver}
          onClick={() => setDataSaver(!dataSaver)}
        />
      </div>
    </div>
  );
}
