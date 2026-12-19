import { Icon } from "@workspace/ui/components/icons/icon";
import { SoundIcon, VideoIcon } from "@workspace/ui/components/icons/icons";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/ui/alert";
import { Button } from "@workspace/ui/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/ui/card";
import { Label } from "@workspace/ui/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/ui/select";
import { useState } from "react";

import { SettingRow } from "~/components/class/setting-row";
import { LiveHeader } from "~/components/live-header";
import { isStaff, type LiveClass } from "~/lib/classes";
import { mediaProblem, playTestSound, useMedia } from "~/lib/use-media";

import { MicMeter } from "./mic-meter";
import { VideoTile } from "./video-tile";

/** A touch screen with no mouse: a phone or a small tablet. */
function onPhone() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(pointer: coarse) and (max-width: 767px)").matches
  );
}

export type RoomSettings = { stream: MediaStream | null; dataSaver: boolean };

/**
 * The green room (docs/live/classroom.md): staff check their camera and mic
 * before anyone sees them; learners check their speakers and choose data
 * saver (the board without the instructor's video).
 */
export function GreenRoom({
  liveClass,
  name,
  onReady,
}: {
  liveClass: LiveClass;
  name: string;
  onReady: (settings: RoomSettings) => void;
}) {
  const staff = isStaff(liveClass.role);
  const media = useMedia({ video: true });
  const [cameraId, setCameraId] = useState<string>();
  const [micId, setMicId] = useState<string>();
  // A phone is most likely on mobile data: save it unless they say not to.
  const [dataSaver, setDataSaver] = useState(() => onPhone());
  const [heard, setHeard] = useState(false);
  const problem = mediaProblem(media.state);

  return (
    <>
      <LiveHeader />
      <main className="mx-auto grid max-w-5xl gap-6 px-4 py-8 lg:grid-cols-[1.4fr_1fr]">
        <div className="flex flex-col gap-4">
          <p className="text-xs font-semibold tracking-[0.14em] text-ink-3 uppercase">
            {staff ? "Before you open the room" : "Before you join"}
          </p>
          <h1 className="font-headline text-4xl tracking-tight text-ink">
            {liveClass.title}
          </h1>
          {staff ? (
            <>
              <VideoTile stream={media.stream} name={name} you />
              {media.state === "on" ? <MicMeter level={media.level} /> : null}
            </>
          ) : (
            <p className="text-ink-3">
              {liveClass.instructor} teaches on the board. You will hear them
              and see the board; your mic stays off until it is your turn to
              speak or drive.
            </p>
          )}
          {problem ? (
            <Alert variant="warn">
              <div>
                <AlertTitle>Camera or mic not working</AlertTitle>
                <AlertDescription>{problem}</AlertDescription>
              </div>
            </Alert>
          ) : null}
        </div>

        <Card className="rounded-2xl">
          <CardHeader>
            <CardTitle>{staff ? "Camera and mic" : "Sound"}</CardTitle>
            <CardDescription>
              {staff
                ? "Only you see this until you open the room."
                : "Turn your sound up and check you can hear."}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            {staff ? (
              media.state === "on" ? (
                <>
                  <DevicePicker
                    label="Camera"
                    devices={media.devices.cameras}
                    value={cameraId}
                    onChange={(id) => {
                      setCameraId(id);
                      void media.start({ cameraId: id, micId });
                    }}
                  />
                  <DevicePicker
                    label="Mic"
                    devices={media.devices.mics}
                    value={micId}
                    onChange={(id) => {
                      setMicId(id);
                      void media.start({ cameraId, micId: id });
                    }}
                  />
                  <Button variant="paper" onClick={media.stop}>
                    Turn camera off
                  </Button>
                </>
              ) : (
                <Button
                  variant="paper"
                  isLoading={media.state === "asking"}
                  onClick={() => void media.start()}
                >
                  <Icon icon={VideoIcon} size={18} />
                  Check camera and mic
                </Button>
              )
            ) : (
              <>
                <Button
                  variant="paper"
                  onClick={() => {
                    playTestSound();
                    setHeard(true);
                  }}
                >
                  <Icon icon={SoundIcon} size={18} />
                  {heard ? "Play the sound again" : "Play a test sound"}
                </Button>
                <SettingRow
                  id="data-saver"
                  title="Save data"
                  hint="The board and the voice, no video. Uses far less data; on by default on a phone."
                  checked={dataSaver}
                  onChange={setDataSaver}
                />
              </>
            )}
            <Button
              variant="rush"
              size="lg"
              className="rounded-full"
              onClick={() => onReady({ stream: media.stream, dataSaver })}
            >
              {staff ? "Open the room" : "Join the class"}
            </Button>
          </CardContent>
        </Card>
      </main>
    </>
  );
}

function DevicePicker({
  label,
  devices,
  value,
  onChange,
}: {
  label: string;
  devices: MediaDeviceInfo[];
  value: string | undefined;
  onChange: (id: string) => void;
}) {
  if (devices.length < 2) return null;
  return (
    <div className="flex flex-col gap-2">
      <Label>{label}</Label>
      <Select value={value ?? devices[0]?.deviceId} onValueChange={onChange}>
        <SelectTrigger className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {devices.map((device, i) => (
            <SelectItem
              key={device.deviceId || i}
              value={device.deviceId || `device-${i}`}
            >
              {device.label || `${label} ${i + 1}`}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
