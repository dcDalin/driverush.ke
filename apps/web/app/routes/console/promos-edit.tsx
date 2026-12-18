/**
 * `/console/promos/:promoId`: one promotion, a modal over the list: its
 * details (the same form as a new one, kind and advertiser kept), its
 * pictures one upload each (the server sizes them and stores them in
 * promo-media), the switch, its history, and archive or delete.
 */
import { Button } from "@workspace/ui/components/ui/button";
import { ServerFormProvider } from "@workspace/ui/components/ui/forms/server";
import { data, Link, useLocation } from "react-router";
import { HoneypotInputs } from "remix-utils/honeypot/react";

import {
  KindBadge,
  MediaUpload,
  PromoFields,
  PromoHistory,
  PromoStatusBadge,
} from "~/components/console/promos";
import {
  CloseTo,
  RouteModal,
  RouteModalBody,
  RouteModalFooter,
  RouteModalHeader,
  useCloseTo,
} from "~/components/console/route-modal";
import { getSupabaseServerEnv } from "~/database/env.server";
import {
  getPromo,
  listAdvertiserOptions,
  listPromoHistory,
} from "~/database/promos/queries";
import { getRequestClient, requireStaff } from "~/lib/auth/require.server";
import { consoleGate, GATED } from "~/lib/console/gate.server";
import { useServerForm } from "~/lib/forms/use-server-form";
import { promoAction } from "~/lib/promos/action.server";
import { mediaKindsFor } from "~/lib/promos/console";
import { kenyaDay, lastDayOf } from "~/lib/promos/dates";
import { type PromoSlot, SavePromoSchema } from "~/schemas/promos";

import type { Route } from "./+types/promos-edit";

export function meta() {
  return [
    { title: "Promotion | Console | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const context = await getRequestClient(request);
  const gate = await consoleGate(context);
  const { supabase, headers } = context;
  if (!gate.ok) return data(GATED, { headers });
  const [promo, history, advertisers] = await Promise.all([
    getPromo(supabase, params.promoId),
    listPromoHistory(supabase, params.promoId),
    listAdvertiserOptions(supabase),
  ]);
  return data(
    {
      promo,
      history,
      advertisers,
      mediaBase: getSupabaseServerEnv().SUPABASE_URL,
    },
    { headers },
  );
}

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return promoAction(staff, request);
}

export default function PromoEdit({ loaderData }: Route.ComponentProps) {
  const closeTo = useCloseTo("/console/promos");
  if ("gated" in loaderData) return null;
  if (!loaderData.promo) return <CloseTo to={closeTo} />;
  return (
    <PromoModal
      key={loaderData.promo.id}
      {...loaderData}
      promo={loaderData.promo}
      closeTo={closeTo}
    />
  );
}

type Loaded = Exclude<Route.ComponentProps["loaderData"], typeof GATED>;

function PromoModal({
  promo,
  history,
  advertisers,
  mediaBase,
  closeTo,
}: Omit<Loaded, "promo"> & {
  promo: NonNullable<Loaded["promo"]>;
  closeTo: string;
}) {
  const { search } = useLocation();
  const here = `/console/promos/${promo.id}`;
  const form = useServerForm({
    schema: SavePromoSchema,
    key: `save-promo:${promo.id}`,
    action: here,
    defaultValues: {
      intent: "save-promo",
      promoId: promo.id,
      advertiserId: promo.advertiser_id,
      kind: promo.kind,
      slug: promo.slug,
      title: promo.title,
      paint: promo.paint,
      ink: promo.ink,
      startsOn: kenyaDay(promo.starts_at),
      endsOn: lastDayOf(promo.ends_at),
      weight: promo.weight,
      paidUntil: promo.paid_until ?? "",
      amountKes: promo.amount_kes ?? "",
      useSchoolLivery: promo.use_school_livery,
      placements: promo.placements
        .filter((p) => p.active)
        .map((p) => p.slot as PromoSlot),
    },
  });
  const { methods, fetcher, formRef, busy } = form;
  const useSchool = Boolean(methods.watch("useSchoolLivery"));
  const media = (promo.media ?? {}) as Record<string, never>;
  const kinds = mediaKindsFor(promo.kind, promo.use_school_livery);
  const confirm = (verb: string) => `${here}/${verb}${search}`;

  return (
    <RouteModal closeTo={closeTo} label="Promotions" size="lg" busy={busy}>
      <RouteModalHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            {promo.title}
            <KindBadge kind={promo.kind} />
            <PromoStatusBadge promo={promo} />
          </span>
        }
        description={`${promo.advertiser?.name ?? "No advertiser"} · /${promo.slug}`}
      />
      <RouteModalBody className="flex flex-col gap-6 pt-4">
        <section className="flex flex-col gap-3">
          <h3 className="m-0 font-display text-[16px] font-semibold text-ink">
            Details
          </h3>
          <ServerFormProvider methods={methods}>
            <fetcher.Form
              ref={formRef}
              method="post"
              action={here}
              onSubmit={methods.handleSubmit}
              noValidate
              className="flex flex-col gap-3"
            >
              <HoneypotInputs />
              <PromoFields
                busy={busy}
                kind={promo.kind}
                advertiserKind={promo.advertiser?.kind ?? null}
                advertisers={advertisers}
                isNew={false}
              />
              <Button
                type="submit"
                variant="rush"
                className="self-start rounded-full"
                isLoading={busy}
              >
                Save details
              </Button>
            </fetcher.Form>
          </ServerFormProvider>
        </section>

        <section className="flex flex-col gap-3">
          <h3 className="m-0 font-display text-[16px] font-semibold text-ink">
            Pictures
          </h3>
          {kinds.length === 0 ? (
            <p className="m-0 text-[14px] text-ink-3">
              {useSchool
                ? "It wears the school's live livery: its cars and roof board. Nothing to upload."
                : "Save the details to choose its pictures."}
            </p>
          ) : (
            kinds.map((kind) => (
              <MediaUpload
                key={kind}
                promoId={promo.id}
                kind={kind}
                current={media[kind]}
                mediaBase={mediaBase}
                action={here}
              />
            ))
          )}
        </section>

        {history.length > 0 ? (
          <section className="flex flex-col gap-3">
            <h3 className="m-0 font-display text-[16px] font-semibold text-ink">
              History
            </h3>
            <PromoHistory events={history} />
          </section>
        ) : null}
      </RouteModalBody>
      <RouteModalFooter closeTo={closeTo} busy={busy} cancelLabel="Done">
        {promo.archived_at ? (
          <Button asChild variant="paper">
            <Link to={confirm("restore")} preventScrollReset>
              Restore
            </Link>
          </Button>
        ) : (
          <Button asChild variant="paper">
            <Link to={confirm("archive")} preventScrollReset>
              Archive
            </Link>
          </Button>
        )}
        {promo.first_active_at ? null : (
          <Button asChild variant="paper">
            <Link to={confirm("delete")} preventScrollReset>
              Delete
            </Link>
          </Button>
        )}
      </RouteModalFooter>
    </RouteModal>
  );
}
