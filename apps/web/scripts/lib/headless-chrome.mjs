/**
 * Runs headless Chrome for the scripts that photograph or print a page,
 * with a profile of its own that is removed when Chrome exits.
 *
 * The profile is the point. Started without `--user-data-dir`, Chrome
 * makes one for the run and leaves its cache behind in
 * `~/Library/Caches/Google/Chrome-headless/` (a `scoped_dir…` folder per
 * launch, never cleaned). A script that takes eighty pictures leaves
 * eighty of them: 4.8 GB had built up, and filled the disk, by
 * 2026-12-01. With a folder of its own the cache lives inside it, and it
 * goes when the folder does. A fresh profile also means no saved
 * progress and no service worker in the picture.
 */
import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

/**
 * `args` as for Chrome itself (`--headless=new` and the address
 * included); `options` as for `execFile`.
 */
export async function runChrome(chrome, args, options = {}) {
  const profile = await mkdtemp(path.join(os.tmpdir(), "dr-chrome-"));
  try {
    return await execFileAsync(
      chrome,
      [`--user-data-dir=${profile}`, ...args],
      { maxBuffer: 1024 * 1024 * 16, ...options },
    );
  } finally {
    // Chrome's helpers can still be letting go of a file: try a few times.
    await rm(profile, { recursive: true, force: true, maxRetries: 4 });
  }
}
