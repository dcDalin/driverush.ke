# Live classes: packages

Every package the live app and its Worker use, why, and what we chose not to
use. Versions are pinned exactly in `apps/live/package.json` for anything
before 1.0 (`partytracks`, `partyserver`, `partysocket`), and kept to the main
app's versions for what both apps share, so packages/board renders the same
in both.

## Shared with the main app

Already in `package.json` today; in the monorepo they come through the shared
packages ([monorepo.md](monorepo.md)).

| Package                                                                                                       | Used for in the live app                                                 |
| ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `react`, `react-dom` 19                                                                                       | The app                                                                  |
| `react-router` 8                                                                                              | The app, in data mode (`createBrowserRouter`), route `loader`s           |
| `three`, `@react-three/fiber` 9, `@react-three/drei` 10, `@react-three/rapier` 2, `@dimforge/rapier3d-compat` | The board, through packages/board ([3d.md](../3d.md))                    |
| `radix-ui`, `tailwindcss` 4, `tailwind-merge`, `sonner`                                                       | shadcn controls in the house look, toasts                                |
| `framer-motion`                                                                                               | Reactions flying up, hands, the control handover banner                  |
| `zustand`                                                                                                     | The screen's own state: layout, open panels, camera mode, data saver     |
| `zod` 4                                                                                                       | Every message, in packages/live-protocol, checked on both sides          |
| `@supabase/supabase-js`, `@supabase/ssr`                                                                      | The session (the shared cookie), `my_live_classes()`, scenes, recordings |
| `vite` 8, `vitest`, `@playwright/test`                                                                        | Build and tests                                                          |

## New: the class

| Package       | Where          | Used for                                                                                                                                                                                                                                                                                                                                            |
| ------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `partytracks` | App and Worker | Cloudflare's own library for its Realtime SFU: push and pull tracks and data channels, renegotiation, recovery from dropped connections, device changes and network switches. `partytracks/client` in the app, `partytracks/react` for its observables as React values, `partytracks/server` for the Worker's proxy that keeps the app token secret |
| `rxjs`        | App            | `partytracks` hands back RxJS observables                                                                                                                                                                                                                                                                                                           |
| `partyserver` | Worker         | The class's Durable Object as a "room": routing by class id, connection lifecycle, hibernation                                                                                                                                                                                                                                                      |
| `partysocket` | App            | The WebSocket to the class: reconnects and buffers by itself                                                                                                                                                                                                                                                                                        |
| `hono`        | Worker         | The Worker's few routes (`/api/join`, `/api/recording/*`, the proxy)                                                                                                                                                                                                                                                                                |
| `jose`        | Worker         | Checking a Supabase access token against Supabase's public keys; signing and checking tickets                                                                                                                                                                                                                                                       |

If `partytracks` lets us down (it is version 0.0.x), the fallback is
Cloudflare's video-room example on the SFU's plain HTTPS API, wrapped in our
own small client. The spike uses `partytracks` and decides
([roadmap.md](roadmap.md#the-spike)).

## New: Google Meet features

| Package                            | Where                             | Used for                                                                                                                                              |
| ---------------------------------- | --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@mediapipe/tasks-vision`          | App, hosts only, loaded on demand | Background blur and backgrounds: the Image Segmenter's selfie model in a web worker ([media.md](media.md#background-blur-and-backgrounds-hosts-only)) |
| `@sapphi-red/web-noise-suppressor` | App, hosts only, loaded on demand | Strong noise cancellation: RNNoise in an `AudioWorklet`                                                                                               |
| `@tanstack/react-virtual`          | App                               | The host's list of up to 200 people: only the visible rows are drawn                                                                                  |
| `perfect-freehand`                 | App                               | Smooth ink strokes                                                                                                                                    |

Built ourselves, with no package, because the browser does it: device lists and
switching, the mic meter and speaking ring (Web Audio), signal bars and quality
steps (`getStats`), screen sharing (`getDisplayMedia`), keeping the phone awake
(`navigator.wakeLock`), floating controls (Document Picture-in-Picture), audio
recording (`MediaRecorder`).

## New: tooling

| Package                           | Used for                                                                                                                      |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `cf` (Cloudflare's CLI)           | The Worker's typed settings (`cloudflare.config.ts`), types (`cf workers types`), secrets and deploys (`cf deploy`)           |
| `@vitejs/plugin-react`            | React in Vite (Fast Refresh), since the app is not React Router's framework mode                                              |
| `@cloudflare/vite-plugin`         | Builds the app and the Worker together; `vite dev` runs the Worker and the Durable Object locally in Cloudflare's own runtime |
| `@cloudflare/vitest-pool-workers` | Tests the Worker and the Durable Object in that runtime                                                                       |
| `turbo`                           | Runs the workspace's builds and checks in order, with caching ([monorepo.md](monorepo.md))                                    |
| `werift`                          | WebRTC in Node, for the simulated learners of the load test ([testing.md](testing.md#the-load-test))                          |

## What we chose not to use

| Not used                        | Why                                                                                                                                       |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| LiveKit (Cloud or self-hosted)  | Very good, but about six times the cost per learner-hour with video; the fallback if Cloudflare fails the spike                           |
| Cloudflare RealtimeKit          | Ready-made meeting screens on the same SFU, but $0.002 a minute (about KES 15 per learner-hour) takes away the reason we chose Cloudflare |
| Supabase Realtime for the class | Quotas per project (200 connections on Free, 500 on Pro); no audio or video ([architecture.md](architecture.md#why-cloudflare))           |
| Yjs or another CRDT             | One authority (the Durable Object) and one editor at a time do not need merging; ordered ops are simpler and smaller                      |
| socket.io                       | `partyserver` and `partysocket` do the same on Durable Objects                                                                            |
| Peer-to-peer (mesh) WebRTC      | 200 people cannot all connect to each other                                                                                               |
| A video recording service       | A class is recorded as audio plus the board's history ([media.md](media.md#recording))                                                    |
| `tus-js-client`                 | Recordings go to R2 as multipart uploads through the Worker, not to Supabase Storage (Supabase's Free plan holds 1 GB)                    |
| Krisp                           | Paid and tied to other providers; RNNoise is enough for a teaching voice                                                                  |
| LiveKit's React components      | House rules: every control is shadcn ([ui.md](../ui.md))                                                                                  |

## Bundle sizes to watch

| What                    | Loaded by                   | Budget (gzipped)                                       |
| ----------------------- | --------------------------- | ------------------------------------------------------ |
| The app's first load    | Everyone                    | The board's own weight plus under 120 KB for the class |
| MediaPipe and its model | Hosts who turn on blur      | A few MB, once, then cached                            |
| RNNoise                 | Hosts who turn on Strong    | About 150 KB, once                                     |
| The replay page         | People watching a recording | Its own chunk                                          |

The build fails when the first load passes its budget, as the main app's
`cold-start:budget` does for the server ([deploying.md](../deploying.md#cold-starts)).
