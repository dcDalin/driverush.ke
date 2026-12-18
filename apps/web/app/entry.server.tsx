/**
 * React Router's own server entry (`react-router reveal entry.server`), with
 * one addition: the settings are checked before the server serves a page.
 */
import { PassThrough } from "node:stream";

import { createReadableStreamFromReadable } from "@react-router/node";
import { isbot } from "isbot";
import type { RenderToPipeableStreamOptions } from "react-dom/server";
import { renderToPipeableStream } from "react-dom/server";
import type { EntryContext, RouterContextProvider } from "react-router";
import { ServerRouter } from "react-router";

import { initEnv } from "~/lib/env/env.server";

// Every setting is checked as the server starts (`app/lib/env/schema.ts`):
// a missing or malformed one stops it here, before it serves anything.
initEnv();

// Loaders stream their slower reads (`~/lib/stream`). Each goes through
// `stream()`, which never rejects; this is the net under that rule. A
// promise that rejects before React Router has taken it would otherwise be
// unhandled, and Node stops the server for that (React Router's suspense
// guide, "Handling early rejections"). Said once in the log, never fatal.
const NET = Symbol.for("driverush.unhandled-rejection-net");
const proc = process as NodeJS.Process & { [NET]?: true };
if (!proc[NET]) {
  proc[NET] = true;
  process.on("unhandledRejection", (reason) => {
    console.error(
      "Unhandled rejection (a read not passed through stream()?)",
      reason,
    );
  });
}

/** How long a streamed read may take before its part shows its error state. */
export const streamTimeout = 5_000;

export default function handleRequest(
  request: Request,
  responseStatusCode: number,
  responseHeaders: Headers,
  routerContext: EntryContext,
  _loadContext: RouterContextProvider,
) {
  // https://httpwg.org/specs/rfc9110.html#HEAD
  if (request.method.toUpperCase() === "HEAD") {
    return new Response(null, {
      status: responseStatusCode,
      headers: responseHeaders,
    });
  }

  return new Promise((resolve, reject) => {
    let shellRendered = false;
    const userAgent = request.headers.get("user-agent");

    // Ensure requests from bots and SPA Mode renders wait for all content to load before responding
    // https://react.dev/reference/react-dom/server/renderToPipeableStream#waiting-for-all-content-to-load-for-crawlers-and-static-generation
    const readyOption: keyof RenderToPipeableStreamOptions =
      (userAgent && isbot(userAgent)) || routerContext.isSpaMode
        ? "onAllReady"
        : "onShellReady";

    // Abort the rendering stream after the `streamTimeout` so it has time to
    // flush down the rejected boundaries
    let timeoutId: ReturnType<typeof setTimeout> | undefined = setTimeout(
      () => abort(),
      streamTimeout + 1000,
    );

    const { pipe, abort } = renderToPipeableStream(
      <ServerRouter context={routerContext} url={request.url} />,
      {
        // React moves a finished Suspense boundary larger than this (12.8 KB
        // by default) to the end of the HTML and swaps it in with a script.
        // An MDX body (`mdx-bodies.tsx`: blog posts, help guides, board
        // guides) is ready before render but longer than that, so the page
        // painted with an empty body, then the text arrived and pushed the
        // rest down (CLS 0.35 on a blog post, Lighthouse 2026-12-13). Text
        // that is ready goes out in place; only content still waiting streams.
        progressiveChunkSize: Number.POSITIVE_INFINITY,
        [readyOption]() {
          shellRendered = true;
          const body = new PassThrough({
            final(callback) {
              // Clear the timeout to prevent retaining the closure and memory leak
              clearTimeout(timeoutId);
              timeoutId = undefined;
              callback();
            },
          });
          const stream = createReadableStreamFromReadable(body);

          responseHeaders.set("Content-Type", "text/html");

          pipe(body);

          resolve(
            new Response(stream, {
              headers: responseHeaders,
              status: responseStatusCode,
            }),
          );
        },
        onShellError(error: unknown) {
          reject(error);
        },
        onError(error: unknown) {
          responseStatusCode = 500;
          // Log streaming rendering errors from inside the shell.  Don't log
          // errors encountered during initial shell rendering since they'll
          // reject and get logged in handleDocumentRequest.
          if (shellRendered) {
            console.error(error);
          }
        },
      },
    );
  });
}
