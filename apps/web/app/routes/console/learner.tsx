/**
 * `/console/learners/:userId`: one learner in full (owner, 2026-11-30):
 * who they are, each of their tracks (their own and one per school they
 * paid; `?track=`) with its practice, their payments and a "Tester" tag
 * for a free pass they took up (owner, 2026-12-18). Read only, but
 * for the su's "Give free time" (owner, 2026-12-06), a modal route
 * (`free-time`) over the page.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { ArrowLeftIcon, PlusIcon } from "@workspace/ui/components/icons/icons";
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import { Money } from "@workspace/ui/components/ui/money";
import { Tabs, TabsList, TabsTrigger } from "@workspace/ui/components/ui/tabs";
import { data, Link, Outlet, useLocation, useSearchParams } from "react-router";

import { PageHeader, Section } from "~/components/console/shell";
import { LearnerProgress } from "~/components/progress/learner-progress";
import { FrameError } from "~/components/school/frame-error";
import { getLearnerDetail } from "~/database/console/learners";
import { getRequestClient } from "~/lib/auth/require.server";
import { consoleGateOf, GATED } from "~/lib/console/gate.server";
import { kenyaDates } from "~/lib/kenya-dates";
import { cachedClientLoader } from "~/lib/offline/client-cache";

import type { Route } from "./+types/learner";

const DATE = kenyaDates({
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Africa/Nairobi",
});
const KES = new Intl.NumberFormat("en-KE", {
  style: "currency",
  currency: "KES",
  maximumFractionDigits: 0,
});

export function meta({ loaderData }: Route.MetaArgs) {
  const who =
    loaderData && "learner" in loaderData
      ? (loaderData.learner.full_name ?? loaderData.learner.email)
      : "Learner";
  return [
    { title: `${who} | Console | DriveRush` },
    { name: "robots", content: "noindex" },
  ];
}

export async function loader({
  request,
  context: router,
  params,
}: Route.LoaderArgs) {
  const context = await getRequestClient(request);
  const gate = consoleGateOf(router);
  const { supabase, headers } = context;
  if (!gate.ok) return data(GATED, { headers });
  const detail = await getLearnerDetail(supabase, params.userId);
  if (!detail) throw data(null, { status: 404, headers });
  return data({ ...detail, su: gate.su }, { headers });
}

/** Offline, the last answer stays on screen (`cachedClientLoader`). */
export const clientLoader = (args: Route.ClientLoaderArgs) =>
  cachedClientLoader(args);

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <FrameError error={error} />;
}

export default function ConsoleLearner({ loaderData }: Route.ComponentProps) {
  const { search } = useLocation();
  const [params, setParams] = useSearchParams();
  if ("gated" in loaderData) return null;
  const { learner, tracks, payments, chosen_track_id, su } = loaderData;
  // An older answer kept offline may have none.
  const freePasses = loaderData.free_passes ?? [];
  const asked = params.get("track");
  const track =
    tracks.find((t) => t.track_id === asked) ??
    tracks.find((t) => t.track_id === chosen_track_id) ??
    tracks[0];
  // The list's filters ride along, but not this page's own `track`.
  const back = new URLSearchParams(search);
  back.delete("track");
  const backSearch = back.toString();
  return (
    <>
      <Button
        asChild
        variant="quiet"
        size="sm"
        className="-mb-7 self-start sm:-mb-9"
      >
        <Link
          to={`/console/learners${backSearch ? `?${backSearch}` : ""}`}
          prefetch="intent"
        >
          <Icon icon={ArrowLeftIcon} size={16} />
          All learners
        </Link>
      </Button>
      <PageHeader
        title={learner.full_name ?? learner.email}
        description={[
          learner.full_name ? learner.email : null,
          `joined ${DATE.format(new Date(learner.joined_at))}`,
          learner.last_sign_in_at
            ? `last signed in ${DATE.format(new Date(learner.last_sign_in_at))}`
            : null,
        ]
          .filter(Boolean)
          .join(" · ")}
        actions={
          su ? (
            <Button asChild variant="paper">
              <Link to="free-time" preventScrollReset>
                <Icon icon={PlusIcon} size={16} />
                Give free time
              </Link>
            </Button>
          ) : undefined
        }
      />
      {freePasses.length > 0 ? (
        <div className="flex flex-col gap-1.5 rounded-2xl border border-line bg-surface px-5 py-4 text-[14px]">
          <span className="flex items-center gap-2 font-semibold text-ink">
            <Badge variant="magenta">Tester</Badge>
            On a free pass from DriveRush
          </span>
          {freePasses.map((f) => (
            <span key={f.invite_id} className="break-words text-ink-3">
              {f.months === 1 ? "1 month" : `${f.months} months`}, started{" "}
              {DATE.format(new Date(f.accepted_at))}: {f.note}
            </span>
          ))}
        </div>
      ) : null}
      {tracks.length > 1 ? (
        <Tabs
          value={track?.track_id}
          onValueChange={(next) =>
            setParams(
              (before) => {
                const after = new URLSearchParams(before);
                after.set("track", next);
                return after;
              },
              { replace: true, preventScrollReset: true },
            )
          }
        >
          <TabsList className="flex-wrap">
            {tracks.map((t) => (
              <TabsTrigger key={t.track_id} value={t.track_id}>
                {t.school_name ?? "Own progress"}
                {t.track_id === chosen_track_id ? " (in use)" : ""}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      ) : null}
      {track ? (
        <>
          <div className="flex flex-wrap gap-2">
            {track.pass_running ? (
              <Badge variant="green">
                Pass running
                {track.pass_ends_at
                  ? ` to ${DATE.format(new Date(track.pass_ends_at))}`
                  : ""}
              </Badge>
            ) : track.pass_ends_at ? (
              <Badge variant="outline">
                Pass ended {DATE.format(new Date(track.pass_ends_at))}
              </Badge>
            ) : (
              <Badge variant="outline">No pass</Badge>
            )}
            {track.school_name && track.joined_at ? (
              <Badge variant="outline">
                Joined {track.school_name}{" "}
                {DATE.format(new Date(track.joined_at))}
              </Badge>
            ) : null}
          </div>
          <LearnerProgress summary={track.summary} detail={track.detail} />
        </>
      ) : null}
      <Section
        title="Payments"
        description="Every pass they started to pay for."
      >
        {payments.length === 0 ? (
          <p className="m-0 rounded-3xl bg-paper-2/60 px-6 py-8 text-center text-[14px] text-ink-3">
            No payments.
          </p>
        ) : (
          <ul className="m-0 flex list-none flex-col divide-y divide-line-soft overflow-hidden rounded-3xl border border-line bg-surface p-0 shadow-[0_3px_0_0_var(--color-paper-lip)]">
            {payments.map((p) => (
              <li
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-[14px]"
              >
                <span>
                  {DATE.format(new Date(p.created_at))} ·{" "}
                  {p.school_name ?? "Own pass"}
                </span>
                <span className="flex items-center gap-2">
                  <span className="tabular-nums">
                    <Money>{KES.format(p.amount_kes)}</Money>
                  </span>
                  <Badge
                    variant={
                      p.status === "succeeded"
                        ? "green"
                        : p.status === "pending"
                          ? "amber"
                          : "outline"
                    }
                  >
                    {p.status}
                  </Badge>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Outlet />
    </>
  );
}
