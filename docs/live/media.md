# Live classes: camera, mic and recording

How audio and video work in a class, from the green room to the recording,
and how a class stays usable on a weak phone network. The packages named here
are listed with their reasons in [packages.md](packages.md).

## Who sends what

| Who     | Sends                                                            | Receives                                                                            |
| ------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Host    | Camera (simulcast), mic, optional screen share, `host-live` data | Co-hosts' camera and mic, learners' mics when given speak, poses                    |
| Co-host | Camera (simulcast), mic                                          | The same as the host                                                                |
| Learner | Mic only when given **speak**; poses only while driving          | The host's and co-hosts' camera layer that fits, every open mic, poses, `host-live` |
| Support | Mic only when they unmute                                        | Like a co-host                                                                      |

No learner ever sends video ([proposed](open-questions.md)). That is the
biggest single saving in the whole design: 200 learners' cameras would be 200
uploads to forward, and a learner's phone would have to decode many video
streams.

All media goes through Cloudflare's SFU, pushed and pulled with
`partytracks`. The Durable Object tells each client which tracks to pull
(`tracks` messages, [realtime-protocol.md](realtime-protocol.md#class-talk)),
and the Worker's proxy refuses pulls of tracks not in the class.

## The green room

Before anyone joins, the app checks their devices. A host's green room:

1. **Camera**: a live preview, a picker of cameras, **Blur** and
   **Background** (none, blur, the school's banner, the DriveRush classroom).
2. **Mic**: a level meter that moves when they speak, a picker, **Noise
   cancellation** (Standard, the browser's own; Strong, RNNoise).
3. **Speakers**: a picker (where the browser allows it) and "Play a test sound".
4. **Network**: a quick check of the connection to the SFU (round trip and
   loss), with "Your connection is weak: we suggest audio only".
5. **Join** (this press also unlocks audio playback on phones).

A learner's green room is shorter: speakers, the test sound, data saver on or
off, and **Join**. They are asked for the mic only when the host first gives
them **speak**, never before.

Permissions:

- The app asks for camera or mic only on a press, with a sentence first saying
  why ("Your instructor and class will hear you").
- A blocked permission shows how to allow it in that browser (Chrome on
  Android, Safari on iPhone, Chrome and Edge on laptops).
- The live app's `Permissions-Policy` allows `camera=(self)` and
  `microphone=(self)` (the main site keeps both off).

## Video

### Capture

- Host camera: asked for 1280×720 at 30 frames a second, accepted as low as
  640×360. Front-facing on a phone used by a co-host.
- Screen share (host and co-host on laptops): `getDisplayMedia`, 1080p at most,
  5 to 15 frames a second (a slide does not need more), sent as its own track
  with "detail" content hint.

### Simulcast

The host's camera is sent as three layers at once; the SFU forwards one to each
viewer, chosen by the viewer's app (Cloudflare's simulcast: the client asks for
a layer by its RID through the tracks update, and the SFU switches at the next
keyframe).

| Layer | Size     | Frames | Bitrate        | Used for                                            |
| ----- | -------- | ------ | -------------- | --------------------------------------------------- |
| `q`   | 320×180  | 15     | about 150 kbps | The small box on a phone (the default for learners) |
| `h`   | 640×360  | 24     | about 400 kbps | The box made bigger on a phone, or a laptop         |
| `f`   | 1280×720 | 30     | about 1.2 Mbps | Full screen on a laptop on a good connection        |

A learner's app picks the smallest layer that fills the box on screen, then
drops one when the network says so. "Data saver" pulls no video at all.

### Weak networks

Every 2 seconds each app reads `getStats` from its connection: round-trip
time, packet loss, jitter, frames decoded and dropped, the available
bandwidth estimate. It shows signal bars and steps down a ladder:

1. `f` to `h` to `q` when loss is over 5% for 6 seconds, or the estimate is
   under the layer's bitrate.
2. Video off ("Your connection is weak: video paused") when `q` still loses
   over 10%.
3. Audio keeps going over everything but the board: Opus copes with heavy loss.
4. The board keeps going even when audio stops: its data is tiny.

It steps back up one rung after 20 seconds of good numbers. The apps send
their numbers to the Durable Object every 10 seconds (`stats`), which shows the
host a one-line class health ("12 learners on a weak connection") and helps
the cost check ([economics.md](economics.md#measuring-c)).

### Background blur and backgrounds (hosts only)

Google Meet does this with a segmentation model in the browser; we do the same.

1. **The device's own effect first.** Some systems blur in the camera itself
   (Chrome exposes `backgroundBlur` in `getCapabilities()` on some platforms;
   macOS and Windows have system camera effects). If it is there, we switch
   that on: it costs the page nothing.
2. **Otherwise MediaPipe in a worker.** `@mediapipe/tasks-vision`'s Image
   Segmenter with the selfie model:
   - Frames come out of the camera track with `MediaStreamTrackProcessor`
     (where the browser has it) or by drawing the video to an `OffscreenCanvas`.
   - The worker segments each frame at 256×256 (the model's size) and
     composes on the graphics card (WebGL2): the person sharp, the background
     blurred (two passes of a Gaussian blur at a quarter size) or replaced by an
     image, the mask's edge feathered.
   - The result goes back as a video track (`MediaStreamTrackGenerator` or
     `VideoTrackGenerator` where available, `canvas.captureStream(30)`
     otherwise) and replaces the camera track being sent, with no renegotiation.
3. **It switches itself off on a slow laptop.** If composing a frame takes
   over 25 ms for 3 seconds, blur turns off and the host is told why.
4. **Backgrounds**: the school's banner (from its media, `docs/schools/media.md`),
   a DriveRush classroom picture, a plain colour. Shipped as WebP, loaded only
   when chosen.
5. **Loaded only when used.** The MediaPipe code and its model (a few MB with
   the WebAssembly) download the first time a host turns blur on, then stay in
   the browser's cache. Learners never download them.

Known risk: MediaPipe's GPU path has had wrong results on iOS Safari for some
models. Hosts are on laptops, so iOS is not a target for blur; the spike checks
it on Safari on macOS ([roadmap.md](roadmap.md#the-spike)).

## Audio

### Capture

- Asked with `echoCancellation`, `noiseSuppression` and `autoGainControl` on,
  mono, 48 kHz.
- Opus at 32 kbps for voices, with DTX (nothing is sent during silence) and
  in-band FEC (forward error correction, which recovers lost packets).
- **Strong noise cancellation** (hosts, optional): RNNoise from
  `@sapphi-red/web-noise-suppressor` in an `AudioWorklet` between the mic and
  the track sent, for an instructor in a noisy yard or office. Off by default,
  because the browser's own suppression is enough most of the time and RNNoise
  costs CPU.

### Playback

- Each pulled audio track plays through one `AudioContext`, so volume, the
  speaking ring and output device are in one place.
- **Phones block audio until a tap**: the Join press starts the
  `AudioContext`. If a phone still blocks it (after coming back from the
  background), a bar says "Tap to hear the class".
- On phones, `playsinline` on every video element, and audio through the
  speaker by default, with an earpiece switch where the phone allows it.

### Who is speaking

A small hook reads each track's level through an `AnalyserNode` 10 times a
second. The loudest voice above a threshold gets the speaking ring; its name
shows under the board for learners ("Wanjiru is speaking"). No package needed.

### Many mics

At most 6 mics open at once ([classroom.md](classroom.md#capacity)). A learner
given **speak** sees "Unmute"; their mic is asked for and pushed only then, and
unpushed when speak is taken away, so 200 learners never hold open mic tracks.

## Devices

- `enumerateDevices` and the `devicechange` event: plugging in a headset offers
  to switch; unplugging the device in use switches to the default and says so.
- A camera or mic in use by another app (`NotReadableError`) says so in words.
- Switching camera or mic mid-class replaces the track in place
  (`replaceTrack`), so nobody else notices.
- **Keeping the phone awake**: `navigator.wakeLock` while in a class.
- **Coming back from the background**: iPhones pause the page; on return the
  app checks every connection, rejoins what dropped, and asks for a fresh
  board snapshot.
- **Floating controls for the host**: Document Picture-in-Picture (Chrome on
  laptops) keeps mute, the brake and the hands in a small window when the host
  switches to another app.

## Recording

A recorded class is **audio plus the board's history**, replayed on the real
board, not a video.

| Part          | Made by                                                                                                | Stored as                                                      |
| ------------- | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| Audio         | The host's app: every voice in the class mixed in its `AudioContext` and recorded with `MediaRecorder` | Opus in WebM (Chrome) or AAC in MP4 (Safari), 10-second chunks |
| Board history | The Durable Object's op log, pose frames sampled at 10 a second, faults, polls, chat                   | One compressed JSON lines file                                 |
| Timing        | Both parts carry the class clock                                                                       | In the events file's header                                    |

- Chunks upload while the class runs, each one a part of an R2 multipart upload
  through the Worker (`POST /api/recording/*`) into the private bucket
  `live-recordings`, so a laptop
  crash loses at most the last chunk.
- At the end, the Durable Object writes the events file and calls
  `live_recording_ready` ([data-model.md](data-model.md#functions)).
- **Replay** (`/c/:classId/replay`): the audio plays; the board replays every
  op and pose in time; the viewer can move the camera freely, jump by chapter
  (each scene load or drive is a chapter), and speed up to 2×. A one-hour
  class is a few MB of events plus about 14 MB of audio.
- If the host's laptop goes before the end, the co-host's app takes over the
  audio recording from that moment (a recording may have a gap, never a lost
  class).
- Everyone sees "Recording" while it is on. Retention and who may watch are in
  [open-questions.md](open-questions.md).
- Later: the same events feed live captions (Cloudflare's WebSocket adapter
  sends the class audio to the Durable Object as PCM; Workers AI turns it into
  text) and a server-side recording that does not depend on the host's laptop.

## Browsers we support

| Who      | Browsers                                                                                            |
| -------- | --------------------------------------------------------------------------------------------------- |
| Hosts    | Chrome, Edge and Safari on a laptop, the last two versions                                          |
| Learners | Chrome on Android 10 or later, Safari on iOS 16 or later, the installed app (PWA), laptops as hosts |

The real-phone list we test on is in [testing.md](testing.md#real-phones).
