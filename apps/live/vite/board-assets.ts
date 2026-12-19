/**
 * The 3D board's files (the cars' models and the classroom's pictures) live
 * once, in the main site's `public/assets/board/`. The live app serves the
 * same files at the same addresses: read from there in dev, and copied into
 * the build, so a class and the main site's board never differ.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import type { Plugin } from "vite";

const PUBLIC = fileURLToPath(new URL("../../web/public/", import.meta.url));
/** The folders shared, under the main site's `public/`. */
const SHARED = ["assets/board/cars", "assets/board/room"];

const TYPES: Record<string, string> = {
  ".glb": "model/gltf-binary",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
};

function filesIn(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesIn(path) : [path];
  });
}

/** A request's file, if it is one of the shared ones. */
function sharedFile(url: string | undefined): string | null {
  const path = decodeURIComponent((url ?? "").split("?")[0] ?? "");
  if (!SHARED.some((dir) => path.startsWith(`/${dir}/`))) return null;
  const file = join(PUBLIC, path);
  if (!file.startsWith(PUBLIC) || !existsSync(file)) return null;
  return statSync(file).isFile() ? file : null;
}

export function boardAssets(): Plugin {
  return {
    name: "driverush:board-assets",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const file = sharedFile(req.url);
        if (!file) return next();
        res.setHeader(
          "Content-Type",
          TYPES[extname(file)] ?? "application/octet-stream",
        );
        res.end(readFileSync(file));
      });
    },
    generateBundle() {
      if (this.environment.name !== "client") return;
      for (const dir of SHARED) {
        for (const file of filesIn(join(PUBLIC, dir))) {
          this.emitFile({
            type: "asset",
            fileName: relative(PUBLIC, file),
            source: readFileSync(file),
          });
        }
      }
    },
  };
}
