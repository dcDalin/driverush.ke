/**
 * A change (any POST, PUT, PATCH or DELETE) must carry a body an action can
 * read. Every action reads `request.formData()` (or `/api/me/push` its
 * JSON), and the platform throws on a body that is no form, which became a
 * 500 and an error report for each bot that probed a page with an empty
 * POST. Our own forms, fetchers and `fetch` calls always say what they send,
 * so anything else is answered 400 before an action runs.
 */
import type { MiddlewareFunction } from "react-router";

const SAFE = new Set(["GET", "HEAD", "OPTIONS"]);

/** Whether a change's `Content-Type` is one an action can read. */
export function readableBody(contentType: string | null): boolean {
  if (!contentType) return false;
  const [type = "", ...params] = contentType
    .split(";")
    .map((part) => part.trim().toLowerCase());
  if (type === "application/x-www-form-urlencoded") return true;
  if (type === "application/json") return true;
  if (type === "multipart/form-data")
    return params.some((p) => /^boundary=.+/.test(p));
  return false;
}

export const formBodies: MiddlewareFunction<Response> = async (
  { request },
  next,
) => {
  if (SAFE.has(request.method)) return next();
  if (readableBody(request.headers.get("Content-Type"))) return next();
  return new Response("This change needs a form.", {
    status: 400,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
};
