import { describe, expect, it, vi } from "vitest";

import type { AppEnv } from "~/lib/env/schema";

import { toolsGateMiddleware, toolsOpenIn } from "./tools-gate.server";

const env = vi.hoisted(() => ({ APP_ENV: "test" as AppEnv }));
vi.mock("~/lib/env/env.server", () => ({ getServerEnv: () => env }));

/** Runs the gate as the router would, answering 200 if it lets through. */
async function ask(appEnv: AppEnv) {
  env.APP_ENV = appEnv;
  const next = vi.fn(async () => new Response("tool"));
  const args = {} as Parameters<typeof toolsGateMiddleware>[0];
  try {
    const res = await toolsGateMiddleware(args, next);
    return {
      status: (res as Response).status,
      reached: next.mock.calls.length,
    };
  } catch (thrown) {
    const { init } = thrown as { init?: ResponseInit };
    return { status: init?.status, reached: next.mock.calls.length };
  }
}

describe("the authoring tools' gate", () => {
  it.each(["development", "test", "staging"] as const)(
    "opens the tools in %s",
    async (appEnv) => {
      expect(toolsOpenIn(appEnv)).toBe(true);
      expect(await ask(appEnv)).toEqual({ status: 200, reached: 1 });
    },
  );

  it("answers 404 in production, before any tool runs", async () => {
    expect(toolsOpenIn("production")).toBe(false);
    expect(await ask("production")).toEqual({ status: 404, reached: 0 });
  });
});
