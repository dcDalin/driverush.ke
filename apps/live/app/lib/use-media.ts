/**
 * The green room's device check (docs/live/media.md): the camera and mic
 * for real, in this browser, before anyone else sees or hears them. Nothing
 * is sent anywhere; in a real class the same stream goes to the SFU.
 */
import { useCallback, useEffect, useRef, useState } from "react";

export type MediaState = "off" | "asking" | "on" | "refused" | "missing";

export type Devices = { cameras: MediaDeviceInfo[]; mics: MediaDeviceInfo[] };

/** Why the browser said no, in words a learner can act on. */
export function mediaProblem(state: MediaState) {
  if (state === "refused") {
    return "The browser was told not to use your camera or mic. Allow them in the address bar, then try again.";
  }
  if (state === "missing") {
    return "No camera or mic was found. Plug one in, or join to listen only.";
  }
  return null;
}

/** 0 to 1, how loud the mic is right now. */
function levelOf(analyser: AnalyserNode, buffer: Uint8Array<ArrayBuffer>) {
  analyser.getByteTimeDomainData(buffer);
  let peak = 0;
  for (const sample of buffer) peak = Math.max(peak, Math.abs(sample - 128));
  return Math.min(1, peak / 64);
}

export function useMedia({ video }: { video: boolean }) {
  const [state, setState] = useState<MediaState>("off");
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [level, setLevel] = useState(0);
  const [devices, setDevices] = useState<Devices>({ cameras: [], mics: [] });
  const stopRef = useRef<() => void>(() => {});

  const stop = useCallback(() => {
    stopRef.current();
    stopRef.current = () => {};
    setStream(null);
    setLevel(0);
    setState("off");
  }, []);

  const start = useCallback(
    async (choice: { cameraId?: string; micId?: string } = {}) => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setState("missing");
        return;
      }
      stopRef.current();
      setState("asking");
      try {
        const next = await navigator.mediaDevices.getUserMedia({
          audio: choice.micId ? { deviceId: { exact: choice.micId } } : true,
          video: video
            ? choice.cameraId
              ? { deviceId: { exact: choice.cameraId } }
              : { width: 640, height: 360 }
            : false,
        });
        const context = new AudioContext();
        const analyser = context.createAnalyser();
        analyser.fftSize = 512;
        context.createMediaStreamSource(next).connect(analyser);
        const buffer = new Uint8Array(analyser.fftSize);
        let frame = 0;
        const tick = () => {
          setLevel(levelOf(analyser, buffer));
          frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
        stopRef.current = () => {
          cancelAnimationFrame(frame);
          void context.close();
          for (const track of next.getTracks()) track.stop();
        };
        const all = await navigator.mediaDevices.enumerateDevices();
        setDevices({
          cameras: all.filter((d) => d.kind === "videoinput"),
          mics: all.filter((d) => d.kind === "audioinput"),
        });
        setStream(next);
        setState("on");
      } catch (error) {
        const name = error instanceof DOMException ? error.name : "";
        setState(
          name === "NotFoundError" || name === "OverconstrainedError"
            ? "missing"
            : "refused",
        );
      }
    },
    [video],
  );

  useEffect(() => () => stopRef.current(), []);

  return { state, stream, level, devices, start, stop };
}

/** A short chime, so a learner knows their speakers work. */
export function playTestSound() {
  const context = new AudioContext();
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.25, context.currentTime + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.9);
  gain.connect(context.destination);
  for (const [i, frequency] of [660, 880].entries()) {
    const tone = context.createOscillator();
    tone.frequency.value = frequency;
    tone.connect(gain);
    tone.start(context.currentTime + i * 0.18);
    tone.stop(context.currentTime + 0.9);
  }
  window.setTimeout(() => void context.close(), 1200);
}
