/**
 * `/go/drive` and `/go/redo`: where a nudge's button lands (`lib/nudges/go`).
 * Nothing is drawn: the route sends the learner on. From an email (a new
 * page) the server answers with the redirect in one request, from the
 * account's progress; from inside the app the phone's copy decides, with
 * no request. Behind the wall, so a guest signs in first and comes back.
 */
import { LoadingPanel } from "@workspace/ui/components/brand/traffic-loader";
import { redirect } from "react-router";

import { signedInOf } from "~/lib/auth/gate.server";
import { goDriveHref, goRedoHref, withNudgeParams } from "~/lib/nudges/go";
import type { LearnerSnapshot } from "~/lib/progress/snapshot";
import { learnerSnapshot } from "~/lib/progress/snapshot.server";
import { phoneSnapshot } from "~/lib/progress/snapshot-phone";
import { parseCourseProgress } from "~/lib/use-course-progress";

import type { Route } from "./+types/go";

function destination(url: URL, snapshot: LearnerSnapshot | null): string {
  const learner = {
    board: parseCourseProgress(snapshot?.stores.board ?? null),
    entitlement: snapshot?.entitlement ?? null,
  };
  const href = url.pathname.endsWith("/redo")
    ? goRedoHref(learner, url.searchParams.get("id"))
    : goDriveHref(learner);
  return withNudgeParams(href, url.searchParams);
}

export async function loader({ request, context, url }: Route.LoaderArgs) {
  const settled = await learnerSnapshot(request, signedInOf(context));
  throw redirect(destination(url, settled.ok ? settled.value : null));
}

export async function clientLoader({
  serverLoader,
  url,
}: Route.ClientLoaderArgs) {
  const phone = phoneSnapshot();
  if (!phone) return serverLoader();
  throw redirect(destination(url, phone));
}

export function meta() {
  return [
    { title: "On your way | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export default function Go() {
  return (
    <main className="grid min-h-dvh place-items-center">
      <LoadingPanel label="On your way" size="lg" />
    </main>
  );
}
