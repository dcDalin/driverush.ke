import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import mdx from "@mdx-js/rollup";
import netlifyReactRouter from "@netlify/vite-plugin-react-router";
import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import type { ServerBuild } from "react-router";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import remarkMdxFrontmatter from "remark-mdx-frontmatter";
import { defineConfig, loadEnv, type Plugin } from "vite";

import { parseServerEnv } from "./app/lib/env/schema";
import remarkLessonBlocks from "./app/lib/lesson/remark-lesson-blocks";

const APP_DIR = fileURLToPath(new URL("./app", import.meta.url));
// Email components shared with the Edge Functions (tsconfig `~emails/*`).
const EMAILS_DIR = fileURLToPath(
  new URL("../../supabase/functions/_shared/emails", import.meta.url),
);
// Plain TypeScript shared with the Edge Functions (tsconfig `~shared/*`).
const SHARED_DIR = fileURLToPath(
  new URL("../../supabase/functions/_shared", import.meta.url),
);

/**
 * Writes an offline list into the client build: every built file some pages
 * need, found by walking their route chunks through their imports, the lazy
 * ones too. A page's HTML only lists what loads first, so without the list
 * the service worker (`public/sw.js`) could not save what is opened later.
 *
 * - `sw-board.json`: the board game (the 3D table, three.js), saved when the
 *   app is installed.
 * - `sw-theory.json`: the theory course (its pages, the player, every
 *   lesson's own chunk), saved the first time a learner opens the course.
 */
function offlineList(
  fileName: string,
  routes: readonly string[],
  /** Files of ours that are not built (pictures in `public/`), to save too. */
  extra: readonly string[] = [],
): Plugin {
  return {
    name: `driverush:offline-list:${fileName}`,
    apply: "build",
    // After Vite's own CSS pass, which drops the empty script of a chunk
    // that is only CSS: listed, it answered 404, and the worker saves a
    // list whole or not at all, so nothing was saved for offline.
    enforce: "post",
    generateBundle(_, bundle) {
      if (this.environment?.name !== "client") return;
      const files = new Set<string>();
      const walk = (chunk: string) => {
        if (files.has(chunk)) return;
        const item = bundle[chunk];
        if (!item || item.type !== "chunk") return;
        files.add(chunk);
        for (const css of item.viteMetadata?.importedCss ?? []) files.add(css);
        for (const next of [...item.imports, ...item.dynamicImports])
          walk(next);
      };
      for (const route of routes) {
        const start = Object.values(bundle).find(
          (item) =>
            item.type === "chunk" && item.facadeModuleId?.includes(route),
        );
        if (!start) {
          this.warn(`No chunk for ${route}: ${fileName} is missing it`);
          continue;
        }
        walk(start.fileName);
      }
      if (files.size === 0) return;
      this.emitFile({
        type: "asset",
        fileName,
        source: JSON.stringify([
          ...[...files].sort().map((file) => `/${file}`),
          ...extra,
        ]),
      });
    },
  };
}

/**
 * The lesson scenes' pictures (vehicles, people, trees, buildings, by the
 * scenes' camera), as the scenes ask for them (with their `?v=`): the list
 * `npm run build:lesson-offline` keeps (every picture a scene or a
 * course cover can show), and the ground's tiles. Saved with the
 * course, so a scene has its cars with no connection.
 */
function lessonPictures(): string[] {
  // The course covers' ground tiles and pictures (still 2.5D drawings).
  const cover = path.join(APP_DIR, "components/course/cover");
  const ground = [
    ...readFileSync(path.join(cover, "ground.ts"), "utf8").matchAll(
      /src:\s*"([^"]+)"/g,
    ),
  ].map((m) => m[1] ?? "");
  const pictures = JSON.parse(
    readFileSync(path.join(cover, "offline.gen.json"), "utf8"),
  ) as string[];
  // The 3D scenes: their models, surfaces and skies, and the board's cars
  // they drive (all named by content or versioned).
  const filesIn = (file: string, pattern: RegExp) =>
    [...readFileSync(path.join(APP_DIR, file), "utf8").matchAll(pattern)].map(
      (m) => m[1] ?? "",
    );
  const world = [
    ...filesIn(
      "components/lesson/world3d/world-assets.gen.ts",
      /"(\/assets\/lesson\/world\/[^"]+)"/g,
    ),
    // The board's cars live in packages/board-core, beside the app.
    ...filesIn(
      "../../../packages/board-core/src/cars.ts",
      /src:\s*"(\/assets\/board\/cars\/[^"]+)"/g,
    ),
  ];
  return [...new Set([...ground, ...pictures, ...world])];
}

/**
 * The release every PostHog event and error is stamped with: the commit Netlify
 * is building (`COMMIT_REF`), or `dev`. A fact about the build, not a setting: set on
 * `process.env` here because Vite reads `VITE_*` variables from it after
 * loading this file.
 */
process.env.VITE_APP_VERSION ??= (process.env.COMMIT_REF ?? "dev").slice(0, 7);

/**
 * Every setting checked before the app runs (`app/lib/env/schema.ts`, as
 * gonasi): `npm run dev` stops before serving and `npm run build` before
 * building when one is missing or malformed. The `.env` files and the
 * shell's own variables count, as they will at run time. Not for
 * `react-router typegen` (the typecheck), which needs no settings.
 */
function checkEnv(): Plugin {
  const check = (mode: string, root: string) => {
    parseServerEnv({ ...loadEnv(mode, root, ""), ...process.env });
  };
  return {
    name: "driverush:check-env",
    configResolved(config) {
      if (process.argv.includes("typegen")) return;
      if (config.command === "build" && config.build.ssr) return;
      check(config.mode, config.root);
    },
  };
}

/**
 * `build.txt`: the release above, so an app that stays open can see that a
 * newer deploy is live and load it on its next move (`app/lib/fresh-build.ts`).
 */
function buildStamp(): Plugin {
  return {
    name: "driverush:build-stamp",
    apply: "build",
    generateBundle() {
      if (this.environment?.name !== "client") return;
      this.emitFile({
        type: "asset",
        fileName: "build.txt",
        source: `${process.env.VITE_APP_VERSION}\n`,
      });
    },
  };
}

/**
 * Loads the app and answers `/` once before the build prerenders its pages
 * (2026-12-12). React Router gives each prerendered page 10 seconds and no
 * retry, and 8.5 lets us set neither. On the host's builder the first page
 * took 6.7 to 8.6 seconds (loading the server bundle, the first render, the
 * root loader's database reads) and failed a deploy at 10 (d9ea764b);
 * on a Mac it takes 0.1. Vite waits for this hook before the preview
 * server listens, so this runs before React Router's clock starts, with no
 * limit but its own. React Router's handler then imports the same bundle
 * (one module cache per process): the code is compiled and the root's lists
 * are already read (`board_schools`, the promotions, the pass prices, kept
 * a few minutes), so every page, the first too, is quick. A warm-up that
 * fails or runs long changes nothing: the pages are built as before.
 */
const WARM_UP_LIMIT_MS = 45_000;

function serverEntries(root: string): string[] {
  const dir = path.join(root, "build", "server");
  const top = path.join(dir, "index.js");
  if (existsSync(top)) return [top];
  // Server bundles (`serverBundles`), one folder each; none today.
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(dir, entry.name, "index.js"))
    .filter((file) => existsSync(file));
}

async function warmUp(root: string): Promise<void> {
  const { createRequestHandler } = await import("react-router");
  for (const entry of serverEntries(root)) {
    // The same address React Router imports it by, so the same module.
    const build = (await import(pathToFileURL(path.resolve(entry)).href)) as
      ServerBuild | (() => Promise<ServerBuild>);
    const handle = createRequestHandler(build, "production");
    for (const page of ["/_.data", "/"]) {
      await (await handle(new Request(`http://localhost${page}`))).text();
    }
  }
}

function prerenderWarmUp(): Plugin {
  return {
    name: "driverush:prerender-warm-up",
    async configurePreviewServer(server) {
      // Only the build's own preview server, while it prerenders.
      if (process.env.IS_RR_BUILD_REQUEST !== "yes") return;
      const started = Date.now();
      let timer: NodeJS.Timeout | undefined;
      try {
        await Promise.race([
          warmUp(server.config.root),
          new Promise((_, reject) => {
            timer = setTimeout(
              () => reject(new Error(`over ${WARM_UP_LIMIT_MS} ms`)),
              WARM_UP_LIMIT_MS,
            );
          }),
        ]);
        console.log(`Prerender warm-up: ${Date.now() - started} ms`);
      } catch (error) {
        console.warn("Prerender warm-up skipped:", error);
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

/**
 * Source maps are only built when they will be sent to PostHog error tracking
 * (`scripts/upload-sourcemaps.mjs` uploads them, then deletes them so they are
 * never served).
 */
const UPLOAD_SOURCEMAPS = Boolean(process.env.POSTHOG_CLI_API_KEY);

/**
 * Each dev server pre-bundles into its own folder, named by its port. They
 * used to share `node_modules/.vite/deps`: a second server (Playwright's app
 * servers, another session's) bundled again into it, and the running one
 * then served its old React beside packages from the new bundle, which
 * import another React ("reading 'useState'" in a lesson's swipe cards).
 */
function devCacheDir(): string | undefined {
  const argv = process.argv;
  if (!argv.includes("dev")) return undefined;
  const at = argv.indexOf("--port");
  const joined = argv.find((arg) => arg.startsWith("--port="));
  const port =
    (at >= 0 ? argv[at + 1] : joined?.slice("--port=".length)) ?? "5730";
  return `node_modules/.vite/dev-${port}`;
}

/**
 * Fewer files (owner, 2026-12-10: the host counts every file a phone
 * fetches). Left alone, the bundler cut a chunk for every set of
 * pages that shares a module: the home page loaded 147 scripts, 81 of them
 * under 2 KB. With these groups it loads 114, the same 1.05 MB.
 *
 *  - `react`: React and the router, on every page.
 *  - `vendor`: the libraries many pages share (the UI kit, forms, toasts),
 *    one file. Never the 3D ones, and never one only a few pages use: those
 *    stay with the pages that load them.
 *
 * Tried and dropped (measured on the home page): merging our own modules by
 * the pages that use them (`entriesAware` with a merge threshold) put the
 * lessons' 3D code on it (6 MB); one file for our small shared modules took
 * their imports along (4.5 MB), and leaving those out needs Rolldown's
 * strict execution order.
 */
const THREE_D =
  /node_modules[\\/](three|three-stdlib|@react-three|@dimforge|troika-[^\\/]+|camera-controls|maath|meshline|postprocessing|@monogrid|detect-gpu|stats-gl|hls\.js|@use-gesture)[\\/]/;
/** Libraries only some pages load: the 3D stack, motion, the map, Lottie, charts. */
const HEAVY =
  /node_modules[\\/](three|three-stdlib|@react-three|@dimforge|troika-[^\\/]+|camera-controls|maath|meshline|postprocessing|@monogrid|detect-gpu|stats-gl|hls\.js|@use-gesture|framer-motion|motion|motion-dom|motion-utils|leaflet|react-leaflet|lottie-web|recharts|d3-[^\\/]+|@supabase)[\\/]/;

/** The app's modules that import a HEAVY library, directly or further down. */
const REACHES_HEAVY = new Set<string>();

/**
 * Fills REACHES_HEAVY from the client build's module graph, before chunks
 * are made: from every HEAVY module up through its static importers.
 */
function markHeavyImporters(): Plugin {
  return {
    name: "driverush:mark-heavy-importers",
    apply: "build",
    applyToEnvironment: (environment) => environment.name === "client",
    buildEnd() {
      REACHES_HEAVY.clear();
      const queue = [...this.getModuleIds()].filter((id) => HEAVY.test(id));
      const seen = new Set(queue);
      while (queue.length > 0) {
        const id = queue.pop()!;
        for (const importer of this.getModuleInfo(id)?.importers ?? []) {
          if (seen.has(importer)) continue;
          seen.add(importer);
          queue.push(importer);
          if (!importer.includes("node_modules")) REACHES_HEAVY.add(importer);
        }
      }
    },
  };
}

const CHUNK_GROUPS = {
  groups: [
    {
      name: "react",
      test: /node_modules[\\/](react|react-dom|scheduler|react-router|@react-router|turbo-stream|cookie|set-cookie-parser)[\\/]/,
      priority: 40,
    },
    {
      name: "vendor",
      test: (id: string) => id.includes("node_modules") && !THREE_D.test(id),
      tags: ["$initial" as const],
      // Only libraries many pages share: one a few pages use (motion in the
      // trainers, the charts) stays with them.
      minShareCount: 12,
      priority: 30,
    },
    // The app's own small modules most pages share (link helpers, hooks,
    // the frame's parts): one file, not 30 tiny ones, so a page asks for
    // ~85 scripts, not ~115 (audit, 2026-12-13: same bytes, -25% requests,
    // ~0.5 s sooner interactive). Only code that reaches no HEAVY library:
    // the 3D stack stays with the pages that use it. 60 pages, not fewer:
    // at 35 every page carried ~120 KB it did not need.
    {
      name: "app",
      test: (id: string) =>
        !id.includes("node_modules") && !REACHES_HEAVY.has(id),
      tags: ["$initial" as const],
      minShareCount: 60,
      priority: 20,
    },
  ],
};

/**
 * Every dependency is bundled into the server build, none left for Node to
 * find in node_modules. A function's cold start costs CPU, and loading
 * ~2,300 separate files (date-fns alone was 826) cost ~2.3 s of it every
 * time (2026-12-08); bundled and tree-shaken it is a few files. Guarded by
 * `npm run cold-start:budget`, see docs/deploying.md, "Cold starts".
 * Left outside: `sharp` (native code, loaded only when a picture is saved),
 * and React Router with React, because the server adapter (Netlify's, or
 * react-router-serve) loads them from node_modules: one copy for both.
 * The build only: in `npm run dev` Vite's module runner would have to run
 * every CommonJS package as an ES module, and fails on the first one
 * (`module is not defined`).
 *
 * Until 2026-12-12 this sat in the top-level `ssr`, which the host's server
 * bundles never saw: it loaded three.js, drei, Rapier, Radix and the rest
 * from node_modules, 2.2 s on a Mac, 7 s and more on the host's builder.
 */
const SERVER_BUNDLE = {
  noExternal: true as const,
  external: [
    "sharp",
    "react",
    "react-dom",
    "react-router",
    "@react-router/node",
    "@react-router/express",
  ],
};

export default defineConfig(({ command }) => ({
  cacheDir: devCacheDir(),
  build: {
    sourcemap: UPLOAD_SOURCEMAPS,
  },
  environments: {
    // The browser's bundle only: the server's is one file loaded once.
    client: {
      build: { rolldownOptions: { output: { codeSplitting: CHUNK_GROUPS } } },
    },
    // The server's: see SERVER_BUNDLE. Under `environments.ssr`, not the
    // top-level `ssr`, which reaches only Vite's own `ssr` environment:
    // React Router builds its server bundle from `environments.ssr`.
    ...(command === "build" ? { ssr: { resolve: SERVER_BUNDLE } } : {}),
  },
  // DriveRush's own port block (573x dev, 574x built previews): 5173 is
  // Vite's default and other projects on this Mac use it. Supabase's
  // site_url and redirect list (supabase/config.toml) follow this port.
  server: { port: 5730, strictPort: true },
  // Dev server only: pre-bundle what lazily loaded code imports (the sign-in
  // sheet, the board game, the 3D trainers), so opening one never makes Vite
  // re-bundle mid-session, which loads a second React and breaks its hooks.
  optimizeDeps: {
    include: [
      "@dnd-kit/core",
      "@hookform/resolvers/zod",
      "class-variance-authority",
      "clsx",
      "posthog-js",
      "radix-ui",
      "remix-toast",
      "sonner",
      "tailwind-merge",
      "three/examples/jsm/geometries/RoundedBoxGeometry.js",
      "three/examples/jsm/libs/meshopt_decoder.module.js",
      "three/examples/jsm/loaders/GLTFLoader.js",
      "three/examples/jsm/loaders/SVGLoader.js",
      "three/examples/jsm/utils/BufferGeometryUtils.js",
      // Imported lazily (the scenes' people, the star moments): found late,
      // they made Vite bundle again mid-visit, and a page holding the old
      // bundle got a second React ("reading 'useRef'" on the board).
      "three/examples/jsm/utils/SkeletonUtils.js",
      "lottie-web/build/player/lottie_light",
      "@react-three/drei",
      "@react-three/fiber",
      "@react-three/rapier",
      "suspend-react",
      "@dimforge/rapier3d-compat",
      "framer-motion",
      "react-day-picker",
      "three",
      "three-stdlib",
      "zustand",
      "zustand/middleware",
      "zustand/react/shallow",
      "@supabase/ssr",
      "@supabase/supabase-js",
      "input-otp",
      "react-hook-form",
      "remix-hook-form",
      "remix-utils/honeypot/react",
      "zod",
      // The console's Insights chart and the practice-event outbox, both
      // loaded only when first needed.
      "recharts",
      "idb",
      // Found late on 2026-12-05, each the same second-React crash: the
      // command menu (`ui/command.tsx`), the board camera's damping
      // (`table/view.tsx`), the lazy branch map, the confetti, the image
      // cropper (`tools/image-region-editor.tsx`).
      "cmdk",
      "maath/easing",
      "leaflet",
      "react-confetti-boom",
      "react-easy-crop",
    ],
  },
  plugins: [
    checkEnv(),
    markHeavyImporters(),
    // MDX must run before reactRouter so .mdx files are JSX by the time the
    // router plugin sees them. `frontmatter` is exported as a named export so
    // routes can pluck `title`, `description`, `slug`, etc.
    {
      enforce: "pre",
      ...mdx({
        remarkPlugins: [
          remarkGfm,
          remarkFrontmatter,
          [remarkMdxFrontmatter, { name: "frontmatter" }],
          // Lessons (`app/content/`) become blocks; other MDX is untouched.
          remarkLessonBlocks,
        ],
        providerImportSource: "~/components/brand/mdx-components",
      }),
    },
    tailwindcss(),
    reactRouter(),
    // Netlify: writes `.netlify/v1/functions/react-router-server.mjs`, the
    // one function that serves every page Netlify has no file for. Harmless
    // locally (`npm start` still runs `build/server/index.js`).
    netlifyReactRouter(),
    prerenderWarmUp(),
    offlineList("sw-board.json", ["/app/routes/board-play.tsx"]),
    offlineList(
      "sw-theory.json",
      [
        "/app/routes/theory.tsx",
        "/app/routes/theory-lesson.tsx",
        "/app/routes/theory-session.tsx",
        "/app/routes/theory-road-test.tsx",
      ],
      lessonPictures(),
    ),
    buildStamp(),
  ],
  resolve: {
    tsconfigPaths: true,
    // `~/` in the MDX pages too: Vite 8.1+ applies tsconfig paths to
    // TypeScript files only, so an `.mdx` import of `~/...` needs the alias.
    alias: [
      { find: /^~\//, replacement: `${APP_DIR}/` },
      {
        find: /^~emails\//,
        replacement: `${EMAILS_DIR}/`,
      },
      { find: /^~shared\//, replacement: `${SHARED_DIR}/` },
    ],
  },
}));
