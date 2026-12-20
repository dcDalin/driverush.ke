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
  PointerIcon,
  StarIcon,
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

/**
 * A learner's keys in the console, a 3 by 2 grid in fixed squares: the
 * hand, the wheel and a signal along the top, the three views below.
 * Their microphone, the sound and saving data are in the top bar.
 */
export function LearnerKeys() {
  const me = useClass((s) => s.room.people[s.me]);
  const place = useClass((s) => queuePlace(s.room.people, s.me));
  const holder = useClass((s) => s.room.control.holder);
  const myId = useClass((s) => s.me);
  const live = useClass((s) => s.room.status === "live");
  const follow = useClass((s) => s.follow);
  const hasCar = useClass((s) => Boolean(s.room.car || s.localCar));
  const send = useClass((s) => s.send);
  const setFollow = useClass((s) => s.setFollow);
  const driving = holder === myId;
  const hand = Boolean(me?.hand);
  const notYet = live ? undefined : "When the class has started.";

  return (
    <div
      role="toolbar"
      aria-label="Your keys"
      className="grid grid-cols-3 grid-rows-2 gap-1 [--key:64px]"
    >
      <CommandKey
        icon={HandIcon}
        label={hand ? "Hand up" : "Hand"}
        help={
          hand
            ? "The instructor sees your hand. Click to lower it."
            : "Raise your hand to ask something."
        }
        reason={notYet}
        active={hand}
        disabled={!live}
        onClick={() => send({ type: hand ? "hand.lower" : "hand.raise" })}
      />
      {driving ? (
        <CommandKey
          icon={CarIcon}
          label="Hand back"
          help="Your turn at the wheel. Click to give it back."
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
          reason={notYet}
          disabled={!live}
          onClick={() => send({ type: "control.ask" })}
        />
      )}
      <ReactionPicker dark>
        <KeyFace icon={StarIcon} label="Signal" />
      </ReactionPicker>
      {VIEWS.map((v) => (
        <CommandKey
          key={v.value}
          icon={v.icon}
          label={v.label}
          help={v.help}
          reason={
            v.value === "car" && !hasCar
              ? "No car on the board yet."
              : undefined
          }
          active={follow === v.value}
          disabled={v.value === "car" && !hasCar}
          onClick={() => setFollow(v.value)}
        />
      ))}
    </div>
  );
}
