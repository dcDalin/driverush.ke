/**
 * Run by `npm install` (`prepare`, after husky). The pre-push hook
 * (`scripts/prepush.ts`) takes minutes, and git opens its connection to
 * GitHub before the hook runs: over SSH, GitHub closes it as idle and the
 * push fails after every check passed ("Connection to github.com closed by
 * remote host"). So this checkout's git sends SSH keepalives. It changes
 * nothing outside a git checkout (Netlify's build), in CI, or where
 * `core.sshCommand` is already set; `ssh` still reads `~/.ssh/config`.
 */
import { spawnSync } from "node:child_process";

const git = (...args) => spawnSync("git", args, { encoding: "utf8" });

const inCheckout =
  git("rev-parse", "--is-inside-work-tree").stdout.trim() === "true";
const set = git("config", "--get", "core.sshCommand").stdout.trim() !== "";

if (inCheckout && !process.env.CI && !process.env.NETLIFY && !set) {
  git(
    "config",
    "core.sshCommand",
    "ssh -o ServerAliveInterval=20 -o ServerAliveCountMax=60",
  );
}
