/**
 * The console's promotions (owner, 2026-12-03): exclusive liveries (at most
 * 5 live at once, worn by learners with no running school pass) and ads in
 * places, with the advertisers who pay for them. Lists keep their search
 * and filters in the address; every change is a modal route or a one-tap
 * switch (`useInlineAction`); the database holds the rules and says no in
 * a sentence (the toast).
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  ChevronRightIcon,
  DeleteIcon,
  UploadIcon,
} from "@workspace/ui/components/icons/icons";
import {
  Alert,
  AlertBody,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/ui/alert";
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import {
  CheckboxGroupField,
  InputField,
  SelectField,
  SwitchField,
} from "@workspace/ui/components/ui/forms/server";
import { Input } from "@workspace/ui/components/ui/input";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@workspace/ui/components/ui/item";
import { Label } from "@workspace/ui/components/ui/label";
import { Switch } from "@workspace/ui/components/ui/switch";
import * as React from "react";
import { Link, useFetcher, useLocation, useNavigation } from "react-router";
import { HoneypotInputs } from "remix-utils/honeypot/react";

import { RouteTabs } from "~/components/console/shell";
import { FilterBar } from "~/components/list/filter-bar";
import { FilterSelect } from "~/components/list/filter-select";
import { SearchInput } from "~/components/list/search-input";
import type { AdvertiserRow, PromoRow } from "~/database/promos/queries";
import { useInlineAction } from "~/lib/forms/use-inline-action";
import { kenyaDate } from "~/lib/kenya-dates";
import {
  MEDIA_LABEL,
  type PromoStatus,
  promoStatus,
  SLOT_LABEL,
  SLOT_MEDIA,
} from "~/lib/promos/console";
import { kenyaDay, lastDayOf } from "~/lib/promos/dates";
import { LIVERY_CAP, publicMediaUrl } from "~/lib/promos/types";
import {
  PROMO_MEDIA_MAX_BYTES,
  PROMO_MEDIA_TYPES,
  type PromoMediaKind,
  type PromoSlot,
} from "~/schemas/promos";

export const PROMOS_HOME = "/console/promos";
export const ADVERTISERS_HOME = "/console/promos/advertisers";

const LIST_CARD =
  "overflow-hidden rounded-3xl border border-line bg-surface shadow-[0_3px_0_0_var(--color-paper-lip)]";

/** Promotions and Advertisers, one strip of tabs over both pages. */
export function PromoTabs() {
  return (
    <RouteTabs
      label="Promotions"
      tabs={[
        { label: "Promotions", to: PROMOS_HOME, end: true },
        { label: "Advertisers", to: ADVERTISERS_HOME },
      ]}
    />
  );
}

// ── Status ────────────────────────────────────────────────────────────────

const STATUS_BADGE: Record<
  PromoStatus,
  { label: string; variant: "green" | "blue" | "outline" | "default" }
> = {
  live: { label: "Live", variant: "green" },
  scheduled: { label: "On, starts later", variant: "blue" },
  ended: { label: "On, dates over", variant: "outline" },
  off: { label: "Off", variant: "default" },
  archived: { label: "Archived", variant: "outline" },
};

export function PromoStatusBadge({ promo }: { promo: PromoRow }) {
  const s = STATUS_BADGE[promoStatus(promo)];
  return <Badge variant={s.variant}>{s.label}</Badge>;
}

export function KindBadge({ kind }: { kind: PromoRow["kind"] }) {
  return kind === "livery" ? (
    <Badge variant="amber">Exclusive livery</Badge>
  ) : (
    <Badge variant="cyan">Ad</Badge>
  );
}

/** "3 of 5 exclusive liveries live", and a note when every place is taken. */
export function LiveryCapNote({
  liveries,
  ads,
}: {
  liveries: number;
  ads: number;
}) {
  const full = liveries >= LIVERY_CAP;
  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 flex flex-wrap gap-x-3 gap-y-1 text-[14px] text-ink-3">
        <span>
          <strong className="font-semibold text-ink tabular-nums">
            {liveries} of {LIVERY_CAP}
          </strong>{" "}
          exclusive liveries live
        </span>
        <span>
          <strong className="font-semibold text-ink tabular-nums">{ads}</strong>{" "}
          {ads === 1 ? "ad" : "ads"} live
        </span>
      </p>
      {full ? (
        <Alert variant="warn">
          <AlertBody>
            <AlertTitle>Every exclusive livery place is taken</AlertTitle>
            <AlertDescription>
              {LIVERY_CAP} are live. Switch one off or archive it before another
              goes live; one with later dates can wait switched off.
            </AlertDescription>
          </AlertBody>
        </Alert>
      ) : null}
    </div>
  );
}

// ── The promotions list ──────────────────────────────────────────────────

const KIND_OPTIONS = [
  { value: "all", label: "Liveries and ads" },
  { value: "livery", label: "Exclusive liveries" },
  { value: "ad", label: "Ads" },
] as const;
const STATUS_OPTIONS = [
  { value: "all", label: "Any status" },
  { value: "live", label: "Live now" },
  { value: "on", label: "Switched on" },
  { value: "off", label: "Switched off" },
  { value: "archived", label: "Archived" },
] as const;

export function PromoFilters({
  total,
  advertisers,
}: {
  /** How many match (the count read ahead of the list). */
  total: number;
  advertisers: { id: string; name: string }[];
}) {
  return (
    <FilterBar
      params={["q", "kind", "status", "advertiser"]}
      search={
        <SearchInput
          label="Search promotions"
          placeholder="Search by title or short name"
        />
      }
      summary={`${total} ${total === 1 ? "promotion" : "promotions"}`}
    >
      <FilterSelect param="kind" label="Kind" options={KIND_OPTIONS} />
      <FilterSelect param="status" label="Status" options={STATUS_OPTIONS} />
      <FilterSelect
        param="advertiser"
        label="Advertiser"
        options={[
          { value: "all", label: "Any advertiser" },
          ...advertisers.map((a) => ({ value: a.id, label: a.name })),
        ]}
      />
    </FilterBar>
  );
}

function dateLine(promo: PromoRow) {
  const from = kenyaDay(promo.starts_at);
  const to = lastDayOf(promo.ends_at);
  return to ? `${from} to ${to}` : `from ${from}`;
}

/** The one-tap switch on a row. */
function ActiveSwitch({ promo }: { promo: PromoRow }) {
  const { pending, submit } = useInlineAction(`promo:${promo.id}`, PROMOS_HOME);
  const busy = pending === "set-promo-active";
  return (
    <Switch
      checked={promo.active}
      disabled={busy || Boolean(promo.archived_at)}
      aria-label={
        promo.active ? `Switch ${promo.title} off` : `Switch ${promo.title} on`
      }
      onCheckedChange={(next) =>
        void submit({
          intent: "set-promo-active",
          promoId: promo.id,
          active: String(next),
        })
      }
    />
  );
}

export function PromoList({ promos }: { promos: PromoRow[] }) {
  const navigation = useNavigation();
  const { search } = useLocation();
  const loading =
    navigation.state === "loading" &&
    navigation.location?.pathname === PROMOS_HOME;
  if (promos.length === 0) {
    return (
      <p className="m-0 rounded-3xl bg-paper-2/60 px-6 py-10 text-center text-[14px] text-ink-3">
        No promotion matches. Clear the filters, or make one.
      </p>
    );
  }
  return (
    <ItemGroup
      aria-busy={loading}
      className={
        loading ? `${LIST_CARD} opacity-60 transition-opacity` : LIST_CARD
      }
    >
      {promos.map((promo, i) => (
        <Item
          key={promo.id}
          className={
            i > 0 ? "rounded-none border-t border-line-soft" : "rounded-none"
          }
        >
          <ItemContent>
            <ItemTitle className="flex flex-wrap items-center gap-2">
              <Link
                to={`${PROMOS_HOME}/${promo.id}${search}`}
                preventScrollReset
                className="underline-offset-2 hover:underline"
              >
                {promo.title}
              </Link>
              <KindBadge kind={promo.kind} />
              <PromoStatusBadge promo={promo} />
            </ItemTitle>
            <ItemDescription className="flex flex-wrap gap-x-1">
              {[
                promo.advertiser?.name ?? "No advertiser",
                `/${promo.slug}`,
                dateLine(promo),
                `weight ${promo.weight}`,
                promo.kind === "ad"
                  ? promo.placements
                      .filter((p) => p.active)
                      .map((p) => SLOT_LABEL[p.slot])
                      .join(", ") || "no place ticked"
                  : promo.use_school_livery
                    ? "wears the school's livery"
                    : null,
              ]
                .filter(Boolean)
                .map((part, j) => (
                  <span key={j} className="max-w-full truncate">
                    {j > 0 ? "· " : ""}
                    {part}
                  </span>
                ))}
            </ItemDescription>
          </ItemContent>
          <ItemActions className="gap-3">
            <ActiveSwitch promo={promo} />
            <Button
              asChild
              variant="ghost"
              size="icon"
              aria-label={`Open ${promo.title}`}
            >
              <Link
                to={`${PROMOS_HOME}/${promo.id}${search}`}
                preventScrollReset
              >
                <Icon icon={ChevronRightIcon} size={18} />
              </Link>
            </Button>
          </ItemActions>
        </Item>
      ))}
    </ItemGroup>
  );
}

// ── The promotion form (new and edit) ────────────────────────────────────

export type AdvertiserOption = {
  id: string;
  name: string;
  kind: "school" | "company";
  school_id: string | null;
  archived_at: string | null;
};

/**
 * The fields of a promotion. Kind and advertiser are chosen once (a new
 * one); an ad ticks its places; a school's livery may wear the school's own.
 */
export function PromoFields({
  busy,
  kind,
  advertiserKind,
  advertisers,
  isNew,
}: {
  busy: boolean;
  kind: "livery" | "ad";
  advertiserKind: "school" | "company" | null;
  advertisers: AdvertiserOption[];
  isNew: boolean;
}) {
  return (
    <>
      {isNew ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectField
            name="kind"
            label="Kind"
            disabled={busy}
            options={[
              { value: "livery", label: "Exclusive livery" },
              { value: "ad", label: "Ad" },
            ]}
          />
          <SelectField
            name="advertiserId"
            label="Advertiser"
            disabled={busy}
            placeholder="Pick one"
            options={advertisers
              .filter((a) => !a.archived_at)
              .map((a) => ({ value: a.id, label: a.name }))}
          />
        </div>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <InputField
          name="title"
          label="Title"
          disabled={busy}
          inputProps={{ placeholder: "Savanna Tyres" }}
        />
        <InputField
          name="slug"
          label="Short name"
          description="Lowercase, for links and analytics."
          disabled={busy}
          inputProps={{ placeholder: "savanna-tyres" }}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <InputField
          name="paint"
          label="Paint colour"
          disabled={busy}
          inputProps={{ placeholder: "#1f6f43" }}
        />
        <InputField
          name="ink"
          label="Ink colour"
          disabled={busy}
          inputProps={{ placeholder: "#0f2d1c" }}
        />
        <InputField
          name="weight"
          label="Weight (1 to 10)"
          disabled={busy}
          inputProps={{ type: "number", min: 1, max: 10, inputMode: "numeric" }}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <InputField
          name="startsOn"
          label="First day"
          disabled={busy}
          inputProps={{ type: "date" }}
        />
        <InputField
          name="endsOn"
          label="Last day (optional)"
          disabled={busy}
          inputProps={{ type: "date" }}
        />
      </div>
      {kind === "ad" ? (
        <CheckboxGroupField
          name="placements"
          label="Where it shows"
          description="Each place needs its picture before it shows."
          disabled={busy}
          options={(Object.keys(SLOT_LABEL) as PromoSlot[]).map((slot) => ({
            value: slot,
            label: `${SLOT_LABEL[slot]} (${MEDIA_LABEL[SLOT_MEDIA[slot]].label.toLowerCase()})`,
          }))}
        />
      ) : advertiserKind === "school" ? (
        <SwitchField
          name="useSchoolLivery"
          label="Wear the school's live livery"
          description="Its cars and roof board, instead of uploading them again."
          disabled={busy}
        />
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <InputField
          name="amountKes"
          label="Deal (KES, optional)"
          description="A record only. No payment goes through here."
          disabled={busy}
          inputProps={{ type: "number", min: 0, inputMode: "numeric" }}
        />
        <InputField
          name="paidUntil"
          label="Paid until (optional)"
          disabled={busy}
          inputProps={{ type: "date" }}
        />
      </div>
    </>
  );
}

// ── Pictures ─────────────────────────────────────────────────────────────

type MediaValue = {
  path?: string;
  hi?: string;
  lo?: string;
  width?: number;
  height?: number;
  metres?: { width: number; height: number };
  cut?: number;
  edge?: string;
};

/** One picture: what is there now, a file to send, and Remove. */
export function MediaUpload({
  promoId,
  kind,
  current,
  mediaBase,
  action,
}: {
  promoId: string;
  kind: PromoMediaKind;
  current: MediaValue | undefined;
  mediaBase: string;
  action: string;
}) {
  const fetcher = useFetcher<{ ok: boolean }>({
    key: `promo-media:${promoId}:${kind}`,
  });
  const busy = fetcher.state !== "idle";
  const sending =
    busy && fetcher.formData?.get("intent") === "upload-promo-media";
  const [problem, setProblem] = React.useState<string | null>(null);
  const formRef = React.useRef<HTMLFormElement>(null);
  const done =
    fetcher.state === "idle" &&
    (fetcher.data as { ok?: boolean } | undefined)?.ok;
  React.useEffect(() => {
    if (done) formRef.current?.reset();
  }, [done]);
  const { label, hint } = MEDIA_LABEL[kind];
  const preview = current?.path ?? current?.lo ?? current?.hi;
  const id = `promo-file-${kind}`;
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-line-soft p-4">
      <div className="flex items-start gap-4">
        <div className="flex h-20 w-32 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-paper-2">
          {preview ? (
            <img
              src={publicMediaUrl(mediaBase, `promo-media/${preview}`)}
              alt={`${label} now`}
              className="max-h-full max-w-full object-contain"
              loading="lazy"
            />
          ) : (
            <span className="text-[12.5px] text-ink-3">None yet</span>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <span className="font-display text-[15px] font-semibold text-ink">
            {label}
          </span>
          <span className="text-[13px] leading-snug text-ink-3">{hint}</span>
          {current?.width && current.height ? (
            <span className="text-[12.5px] text-ink-3 tabular-nums">
              {current.width} x {current.height}
            </span>
          ) : null}
        </div>
      </div>
      <fetcher.Form
        ref={formRef}
        method="post"
        action={action}
        encType="multipart/form-data"
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          const file = new FormData(event.currentTarget).get("file");
          const bad =
            !(file instanceof File) || file.size === 0
              ? "Choose a picture."
              : file.size > PROMO_MEDIA_MAX_BYTES
                ? "At most 5 MB."
                : !(PROMO_MEDIA_TYPES as readonly string[]).includes(file.type)
                  ? "A PNG, JPEG or WebP picture."
                  : null;
          setProblem(bad);
          if (bad) event.preventDefault();
        }}
      >
        <HoneypotInputs />
        <input type="hidden" name="intent" value="upload-promo-media" />
        <input type="hidden" name="promoId" value={promoId} />
        <input type="hidden" name="kind" value={kind} />
        {kind === "top_board" ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <BoardInput
              name="boardWidth"
              label="Width (m)"
              value={current?.metres?.width ?? 1.35}
              step="0.01"
            />
            <BoardInput
              name="boardHeight"
              label="Height (m)"
              value={current?.metres?.height ?? 0.45}
              step="0.01"
            />
            <BoardInput
              name="boardCut"
              label="Corner cut (m)"
              value={current?.cut ?? 0.04}
              step="0.01"
            />
            <BoardInput
              name="boardEdge"
              label="Edge colour"
              value={current?.edge ?? "#e3271b"}
            />
          </div>
        ) : null}
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <Label htmlFor={id} className="sr-only">
              {label}
            </Label>
            <Input
              id={id}
              name="file"
              type="file"
              accept={PROMO_MEDIA_TYPES.join(",")}
              disabled={busy}
              aria-invalid={problem ? true : undefined}
              aria-describedby={problem ? `${id}-problem` : undefined}
            />
          </div>
          <Button
            type="submit"
            variant="rush"
            isLoading={sending}
            disabled={busy}
          >
            <Icon icon={UploadIcon} size={16} />
            {current ? "Replace" : "Upload"}
          </Button>
          {current ? (
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              isLoading={busy && !sending}
              onClick={() =>
                void fetcher.submit(
                  { intent: "remove-promo-media", promoId, kind },
                  { method: "POST", action },
                )
              }
            >
              <Icon icon={DeleteIcon} size={16} />
              Remove
            </Button>
          ) : null}
        </div>
        {problem ? (
          <p id={`${id}-problem`} className="m-0 text-[12.5px] text-rush">
            {problem}
          </p>
        ) : null}
      </fetcher.Form>
    </div>
  );
}

function BoardInput({
  name,
  label,
  value,
  step,
}: {
  name: string;
  label: string;
  value: number | string;
  step?: string;
}) {
  const id = React.useId();
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        name={name}
        defaultValue={String(value)}
        type={step ? "number" : "text"}
        step={step}
        inputMode={step ? "decimal" : undefined}
      />
    </div>
  );
}

// ── History ──────────────────────────────────────────────────────────────

const ACTION_LABEL: Record<string, string> = {
  promo_created: "Made",
  promo_edited: "Edited",
  promo_media_changed: "Pictures changed",
  promo_activated: "Switched on",
  promo_deactivated: "Switched off",
  promo_archived: "Archived",
  promo_restored: "Restored",
  placement_on: "Place on",
  placement_off: "Place off",
};

export function PromoHistory({
  events,
}: {
  events: {
    id: string;
    action: string;
    to_values: unknown;
    occurred_at: string;
  }[];
}) {
  if (events.length === 0) return null;
  return (
    <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
      {events.map((e) => {
        const to = (e.to_values ?? {}) as Record<string, unknown>;
        const slot =
          typeof to.slot === "string" ? SLOT_LABEL[to.slot as PromoSlot] : null;
        const fields = Object.keys(to).filter(
          (k) => k !== "slot" && k !== "active",
        );
        return (
          <li
            key={e.id}
            className="flex flex-wrap gap-x-2 text-[13px] text-ink-3"
          >
            <span className="tabular-nums">
              {kenyaDate(new Date(e.occurred_at), {
                dateStyle: "medium",
                timeStyle: "short",
                timeZone: "Africa/Nairobi",
              })}
            </span>
            <span className="font-semibold text-ink">
              {ACTION_LABEL[e.action] ?? e.action}
            </span>
            {slot ? <span>{slot}</span> : null}
            {e.action === "promo_edited" && fields.length > 0 ? (
              <span>{fields.join(", ")}</span>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

// ── Advertisers ──────────────────────────────────────────────────────────

const SHOW_OPTIONS = [
  { value: "current", label: "Current" },
  { value: "archived", label: "Archived" },
  { value: "all", label: "Current and archived" },
] as const;

export function AdvertiserFilters({ total }: { total: number }) {
  return (
    <FilterBar
      params={["q", "show"]}
      search={
        <SearchInput
          label="Search advertisers"
          placeholder="Search by name or contact email"
        />
      }
      summary={`${total} ${total === 1 ? "advertiser" : "advertisers"}`}
    >
      <FilterSelect param="show" label="Show" options={SHOW_OPTIONS} />
    </FilterBar>
  );
}

export function AdvertiserList({
  advertisers,
}: {
  advertisers: AdvertiserRow[];
}) {
  const { search } = useLocation();
  if (advertisers.length === 0) {
    return (
      <p className="m-0 rounded-3xl bg-paper-2/60 px-6 py-10 text-center text-[14px] text-ink-3">
        No advertiser matches. Clear the filters, or add one.
      </p>
    );
  }
  return (
    <ItemGroup className={LIST_CARD}>
      {advertisers.map((a, i) => {
        const count = a.promos[0]?.count ?? 0;
        return (
          <Item
            key={a.id}
            asChild
            className={
              i > 0 ? "rounded-none border-t border-line-soft" : "rounded-none"
            }
          >
            <Link
              to={`${ADVERTISERS_HOME}/${a.id}${search}`}
              preventScrollReset
            >
              <ItemContent>
                <ItemTitle className="flex flex-wrap items-center gap-2">
                  {a.name}
                  {a.kind === "school" ? (
                    <Badge variant="blue">School</Badge>
                  ) : (
                    <Badge variant="default">Company</Badge>
                  )}
                  {a.archived_at ? (
                    <Badge variant="outline">Archived</Badge>
                  ) : null}
                </ItemTitle>
                <ItemDescription className="flex flex-wrap gap-x-1">
                  {[
                    a.school ? `/${a.school.slug}` : null,
                    a.contact_name,
                    a.contact_email,
                    `${count} ${count === 1 ? "promotion" : "promotions"}`,
                  ]
                    .filter(Boolean)
                    .map((part, j) => (
                      <span key={j} className="max-w-full truncate">
                        {j > 0 ? "· " : ""}
                        {part}
                      </span>
                    ))}
                </ItemDescription>
              </ItemContent>
              <ItemActions>
                <Icon
                  icon={ChevronRightIcon}
                  size={18}
                  className="text-ink-3"
                />
              </ItemActions>
            </Link>
          </Item>
        );
      })}
    </ItemGroup>
  );
}
