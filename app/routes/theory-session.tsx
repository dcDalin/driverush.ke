/**
 * `/theory/review` and `/theory/mistakes`: a Review or a Mistakes session
 * of theory questions (`session-player.tsx`), picked on the phone from the
 * learner's own progress. Behind `VITE_THEORY`, kept out of search.
 */
import { data } from "react-router";

import {
  type SessionKind,
  SessionPlayer,
} from "~/components/lesson/session-player";
import { theoryOn } from "~/lib/lesson/theory-flag";

import type { Route } from "./+types/theory-session";

function sessionData(url: URL) {
  if (!theoryOn()) throw data("Not found", { status: 404 });
  const kind: SessionKind = url.pathname.endsWith("/mistakes")
    ? "mistakes"
    : "review";
  return { kind };
}

export function loader({ url }: Route.LoaderArgs) {
  return sessionData(url);
}

/** On a move from another page: worked out on the phone, no server. */
export function clientLoader({ url }: Route.ClientLoaderArgs) {
  return sessionData(url);
}

export function meta({ loaderData }: Route.MetaArgs) {
  return [
    {
      title: `${loaderData?.kind === "mistakes" ? "Mistakes" : "Review"} · DriveRush`,
    },
    { name: "robots", content: "noindex, follow" },
  ];
}

export default function TheorySession({ loaderData }: Route.ComponentProps) {
  return <SessionPlayer key={loaderData.kind} kind={loaderData.kind} />;
}
