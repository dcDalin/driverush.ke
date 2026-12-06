/**
 * Calls route loaders and actions the way React Router does, as a given
 * person (thinkrush `apps/admin/test/harness.ts`): a real password sign-in
 * fills a cookie jar, and the request carries those cookies.
 */
import { createServerClient } from "@supabase/ssr";
import { RouterContextProvider } from "react-router";
import { getToast } from "remix-toast";
import { inject } from "vitest";

import { signedInMiddleware } from "~/lib/auth/gate.server";
import { consoleGateMiddleware } from "~/lib/console/gate.server";
import { type Settled, unwrap } from "~/lib/stream";

import { onboard, SEED_PASSWORD, serviceClient } from "../db/helpers";
import { completeTwoStep } from "../support/two-step";

export async function signInCookies(
  email: string,
  password = SEED_PASSWORD,
): Promise<string> {
  const { url, publishableKey } = inject("supabase");
  const jar = new Map<string, string>();
  const client = createServerClient(url, publishableKey, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (cookies) => {
        for (const { name, value } of cookies) {
          if (value) jar.set(name, value);
          else jar.delete(name);
        }
      },
    },
  });
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  // Staff give their authenticator code too (two-step sign-in): the jar
  // then holds the aal2 session.
  await completeTwoStep(client);
  return [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
}

/** A confirmed account with a password, made for one test. */
export function freshEmail(label: string) {
  return `${label}-${crypto.randomUUID().slice(0, 8)}@routes.test`;
}

/** A confirmed account, onboarded unless asked (as /welcome leaves it). */
export async function makeAccount(
  label: string,
  email = freshEmail(label),
  { onboarded = true }: { onboarded?: boolean } = {},
) {
  const { data, error } = await serviceClient().auth.admin.createUser({
    email,
    password: SEED_PASSWORD,
    email_confirm: true,
  });
  if (error) throw error;
  const username = onboarded ? await onboard(data.user.id, label) : null;
  return { email, id: data.user.id, username };
}

export function getRequest(path: string, cookie?: string) {
  return new Request(`http://localhost${path}`, {
    headers: cookie ? { Cookie: cookie } : {},
  });
}

/** A form post, with the honeypot's trap field left empty like a person would. */
export function postRequest(
  path: string,
  fields: Record<string, string>,
  cookie?: string,
) {
  const body = new FormData();
  body.set("name__confirm", "");
  for (const [key, value] of Object.entries(fields)) body.set(key, value);
  return new Request(`http://localhost${path}`, {
    method: "POST",
    body,
    headers: cookie ? { Cookie: cookie } : {},
  });
}

/** remix-hook-form posts every value JSON-encoded. */
export function remixFields(
  values: Record<string, unknown>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(values).map(([key, value]) => [key, JSON.stringify(value)]),
  );
}

type DataResult = { data: unknown; init: ResponseInit | null };

/** What `data()` / remix-toast returned, or the status of what was thrown. */
export async function run(
  fn: () => Promise<unknown>,
): Promise<{ status: number; data: any; headers: Headers }> {
  try {
    const out = (await fn()) as DataResult | Response;
    if (out instanceof Response)
      return { status: out.status, data: null, headers: out.headers };
    const init = out.init ?? {};
    return {
      status: init.status ?? 200,
      data: out.data,
      headers: new Headers(init.headers),
    };
  } catch (thrown) {
    if (thrown instanceof Response)
      return { status: thrown.status, data: null, headers: thrown.headers };
    const result = thrown as DataResult;
    if (result && typeof result === "object" && "init" in result) {
      return {
        status: result.init?.status ?? 500,
        data: result.data,
        headers: new Headers(result.init?.headers),
      };
    }
    throw thrown;
  }
}

/** The flash toast an action set, read back the way the root loader reads it. */
export async function flashOf(headers: Headers): Promise<string> {
  // Every cookie the answer set (a session's may come first).
  const cookie = headers
    .getSetCookie()
    .map((c) => c.split(";")[0] ?? "")
    .join("; ");
  const { toast } = await getToast(
    new Request("http://localhost/", { headers: { Cookie: cookie } }),
  );
  return toast?.message ?? "";
}

/**
 * The arguments React Router hands a loader or action: the request, the
 * clean `url` it was made for (`future.v8_passThroughRequests`), and a
 * fresh router context for middleware to fill.
 */
export function routeArgs(args: {
  request: Request;
  params?: Record<string, string>;
}): never {
  return {
    params: {},
    ...args,
    url: new URL(args.request.url),
    pattern: "",
    context: new RouterContextProvider(),
  } as never;
}

/**
 * `routeArgs` for a loader under the console, after the console layout's
 * middleware has asked the gate (`consoleGateMiddleware`), as React Router
 * runs it before every console loader.
 */
export async function consoleArgs(args: {
  request: Request;
  params?: Record<string, string>;
}): Promise<never> {
  const built = routeArgs(args);
  await consoleGateMiddleware(built, async () => new Response());
  return built;
}

/**
 * `routeArgs` for a loader or action behind the sign-in wall, after the
 * wall's middleware has let the caller through (`signedInMiddleware`), as
 * React Router runs it first. A guest or someone not onboarded makes it
 * throw its redirect, which `run` reads as a 302.
 */
export async function signedInArgs(args: {
  request: Request;
  params?: Record<string, string>;
}): Promise<never> {
  const built = routeArgs(args);
  await signedInMiddleware(built, async () => new Response());
  return built;
}

/** A loader's streamed read (`~/lib/stream`), awaited and unwrapped. */
export async function streamedOf<T>(
  read: Promise<Settled<T>> | Settled<T>,
): Promise<T> {
  return unwrap(await read);
}

/** `/pass/done`'s answer with its streamed outcome in (Paystack asked). */
export async function doneOf<
  D extends { state: string } & { outcome?: Promise<Settled<object>> },
>(d: D): Promise<D & Record<string, unknown>> {
  return d.state === "checking" && d.outcome
    ? { ...d, ...unwrap(await d.outcome) }
    : d;
}
