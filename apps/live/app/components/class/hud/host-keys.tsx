/**
 * The instructor's own keys at the right of the console: voice, camera,
 * the wheel, the board's time, everyone's view, the recording.
 */
import {
  CarIcon,
  FocusIcon,
  MicIcon,
  MicOffIcon,
  PauseIcon,
  PlayIcon,
  RecordIcon,
  SettingsIcon,
  StopIcon,
  VideoIcon,
  VideoOffIcon,
} from "@workspace/ui/components/icons/icons";

import { useClass } from "~/lib/class/store";

import { KEY_GRID } from "./command-console";
import { CommandKey } from "./command-key";

export function HostKeys({ stream }: { stream: MediaStream | null }) {
  const me = useClass((s) => s.room.people[s.me]);
  const camOn = useClass((s) => s.camOn);
  const setCamOn = useClass((s) => s.setCamOn);
  const holder = useClass((s) => s.room.control.holder);
  const hostDriving = useClass((s) => s.hostDriving);
  const world = useClass((s) => s.room.board.world);
  const recording = useClass((s) => s.room.recording);
  const status = useClass((s) => s.room.status);
  const send = useClass((s) => s.send);
  const requestView = useClass((s) => s.requestView);
  const setHostDriving = useClass((s) => s.setHostDriving);
  const hasCamera = Boolean(stream?.getVideoTracks().length);
  const setWorld = (change: Partial<typeof world>) =>
    send({
      type: "op",
      clientOpId: crypto.randomUUID(),
      op: { type: "world.set", world: change },
    });
  const nextSpeed =
    world.timeScale === 1 ? 0.5 : world.timeScale === 0.5 ? 0.25 : 1;
  const speedSaid =
    world.timeScale === 1 ? "1×" : world.timeScale === 0.5 ? "½×" : "¼×";
  return (
    <div role="toolbar" aria-label="Class controls" className={KEY_GRID}>
      <CommandKey
        icon={me?.mic ? MicIcon : MicOffIcon}
        label={me?.mic ? "Mute" : "Unmute"}
        help={
          me?.mic
            ? "Everyone hears you. Click to go quiet."
            : "Nobody hears you."
        }
        active={!me?.mic}
        onClick={() => send({ type: "mic", on: !me?.mic })}
      />
      <CommandKey
        icon={camOn ? VideoIcon : VideoOffIcon}
        label="Camera"
        help="Your camera, in the class's corner."
        active={hasCamera && !camOn}
        disabled={!hasCamera}
        onClick={() => setCamOn(!camOn)}
      />
      {holder ? (
        <CommandKey
          icon={StopIcon}
          label="Brake"
          help="Stop the learner's car and take the wheel back."
          danger
          onClick={() => send({ type: "control.take" })}
        />
      ) : (
        <CommandKey
          icon={CarIcon}
          label={hostDriving ? "Driving" : "Drive"}
          help="Drive the school car yourself, with the arrow keys."
          active={hostDriving}
          disabled={status !== "live"}
          onClick={() => setHostDriving(!hostDriving)}
        />
      )}
      <CommandKey
        icon={FocusIcon}
        label="Look here"
        help="Everyone's view comes to yours."
        onClick={() => requestView({ kind: "focus" })}
      />
      <CommandKey
        icon={world.paused ? PlayIcon : PauseIcon}
        label={world.paused ? "Play" : "Pause"}
        help="Stop the board's traffic and the driven car for everyone."
        active={world.paused}
        onClick={() => setWorld({ paused: !world.paused })}
      />
      <CommandKey
        icon={SettingsIcon}
        label={`Speed ${speedSaid}`}
        help="Slow the board down to talk a moment through."
        active={world.timeScale !== 1}
        onClick={() => setWorld({ timeScale: nextSpeed })}
      />
      <CommandKey
        icon={RecordIcon}
        label={recording ? "Recording" : "Record"}
        help="Keep the class to watch again."
        active={recording}
        onClick={() => send({ type: "recording", on: !recording })}
      />
    </div>
  );
}
