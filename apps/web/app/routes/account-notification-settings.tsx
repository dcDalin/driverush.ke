/**
 * `/account/notifications/settings` (owner, 2026-11-30): what the signed-in
 * person hears, so it never gets too busy. For each school they run: how
 * much of it (everything, my branches and the students I added, or
 * nothing), then each kind with In the app, Email and (2026-12-12) Push
 * switches, push going to this phone once allowed here (the row at the
 * top, `PushOptIn`), instead of the email. Then
 * their own kinds (as a learner, team invites) and, for staff, the
 * console's. Each switch saves at once (`useInlineAction`).
 *
 * First of all, one switch for every email (owner, 2026-12-21: people
 * wrote in asking for no more emails): off, DriveRush emails them nothing
 * (`set_my_emails`, the same list the emails' "Unsubscribe from all
 * emails" writes), and each kind's Email switch waits, kept as it was, for
 * the day they turn emails back on.
 */
import { Button } from "@workspace/ui/components/ui/button";
import { Label } from "@workspace/ui/components/ui/label";
import { Skeleton, SkeletonGroup } from "@workspace/ui/components/ui/skeleton";
import { Switch } from "@workspace/ui/components/ui/switch";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/ui/toggle-group";
import { cn } from "@workspace/ui/lib/utils";
import { data, Link } from "react-router";
import { z } from "zod";

import {
  ACCOUNT_CARD,
  AccountColumn,
  AccountPage,
  AccountSignIn,
} from "~/components/account/account-page";
import { Streamed } from "~/components/data/streamed";
import { PageHero } from "~/components/page/page-hero";
import { PushOptIn } from "~/components/push/push-opt-in";
import { isStaffRole } from "~/database/auth/roles";
import {
  myEmailsOff,
  myNotificationSettings,
  type NotificationSetting,
  setMyEmails,
  setNotificationPreference,
  setNotificationPush,
  setNotificationScope,
} from "~/database/notifications";
import { listMySchools } from "~/database/schools/queries";
import { getRequestClient, requireUser } from "~/lib/auth/require.server";
import { formFields } from "~/lib/forms/form-intent";
import { dataWithError } from "~/lib/forms/toast.server";
import { useInlineAction } from "~/lib/forms/use-inline-action";
import { type Audience, KINDS } from "~/lib/notifications/kinds";
import { stream } from "~/lib/stream";
import { IdSchema } from "~/schemas/fields";

import type { Route } from "./+types/account-notification-settings";

export function meta() {
  return [
    { title: "Notification settings | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export async function loader({ request }: Route.LoaderArgs) {
  const { supabase, headers, caller } = await getRequestClient(request);
  if (!caller.signedIn) return data({ signedIn: false as const }, { headers });
  // The page's frame: the schools they run and whether they are staff,
  // which decide its sections and rows (the kinds are code). The switches
  // stream in behind those rows, drawn for real (owner, 2026-12-05).
  const schools = await listMySchools(supabase);
  const settings = stream(
    Promise.all([myNotificationSettings(supabase), myEmailsOff(supabase)]).then(
      ([rows, emailsOff]) => ({ rows, emailsOff }),
    ),
  );
  return data(
    {
      signedIn: true as const,
      schools,
      staff: isStaffRole(caller.role),
      settings,
    },
    { headers },
  );
}

const Flag = z.enum(["true", "false"]).transform((v) => v === "true");
const ChangeSchema = z.discriminatedUnion("intent", [
  z.object({
    intent: z.literal("set-pref"),
    kind: z.string().regex(/^[a-z_]{3,48}$/),
    schoolId: IdSchema.optional(),
    inApp: Flag,
    email: Flag,
  }),
  z.object({
    intent: z.literal("set-push"),
    kind: z.string().regex(/^[a-z_]{3,48}$/),
    schoolId: IdSchema.optional(),
    on: Flag,
  }),
  z.object({
    intent: z.literal("set-scope"),
    schoolId: IdSchema,
    scope: z.enum(["all", "mine", "none"]),
  }),
  z.object({ intent: z.literal("set-emails"), on: Flag }),
]);

export async function action({ request }: Route.ActionArgs) {
  const { supabase, headers } = await requireUser(request);
  const parsed = ChangeSchema.safeParse(formFields(await request.formData()));
  if (!parsed.success) {
    return dataWithError(
      { ok: false as const },
      "Something is missing. Reload and try again.",
      { status: 400, headers },
    );
  }
  const v = parsed.data;
  const result =
    v.intent === "set-pref"
      ? await setNotificationPreference(supabase, {
          kind: v.kind,
          schoolId: v.schoolId ?? null,
          inApp: v.inApp,
          email: v.email,
        })
      : v.intent === "set-push"
        ? await setNotificationPush(supabase, {
            kind: v.kind,
            schoolId: v.schoolId ?? null,
            on: v.on,
          })
        : v.intent === "set-scope"
          ? await setNotificationScope(supabase, v.schoolId, v.scope)
          : await setMyEmails(supabase, v.on);
  if (result.error)
    return dataWithError({ ok: false as const }, result.error, { headers });
  return data({ ok: true as const }, { headers });
}

const SCOPES = [
  { value: "all", label: "Everything" },
  { value: "mine", label: "My branches and students" },
  { value: "none", label: "Nothing" },
] as const;

function KindRow({
  s,
  emailsOff,
}: {
  s: NotificationSetting;
  emailsOff: boolean;
}) {
  const id = `${s.kind}:${s.school_id ?? "all"}`;
  const { pending, submit } = useInlineAction(`pref:${id}`);
  const push = useInlineAction(`push:${id}`);
  const busy = pending !== null || push.pending !== null;
  const save = (inApp: boolean, email: boolean) =>
    submit({
      intent: "set-pref",
      kind: s.kind,
      ...(s.school_id ? { schoolId: s.school_id } : {}),
      inApp: String(inApp),
      email: String(email),
    });
  return (
    <li className={ROW}>
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="text-[15px] font-semibold">{s.label}</span>
        <span className="text-[13.5px] text-ink-3">{s.description}</span>
      </div>
      <div className="flex shrink-0 items-center gap-4">
        <span className="flex items-center gap-2">
          <Switch
            id={`${id}:app`}
            checked={s.in_app}
            disabled={busy}
            onCheckedChange={(on) => save(on, s.email)}
          />
          <Label htmlFor={`${id}:app`} className="text-[13px]">
            In the app
          </Label>
        </span>
        <span className="flex items-center gap-2">
          <Switch
            id={`${id}:email`}
            checked={s.email && !emailsOff}
            disabled={busy || emailsOff}
            onCheckedChange={(on) => save(s.in_app, on)}
          />
          <Label htmlFor={`${id}:email`} className="text-[13px]">
            Email
          </Label>
        </span>
        <span className="flex items-center gap-2">
          <Switch
            id={`${id}:push`}
            checked={s.push}
            disabled={busy}
            onCheckedChange={(on) =>
              push.submit({
                intent: "set-push",
                kind: s.kind,
                ...(s.school_id ? { schoolId: s.school_id } : {}),
                on: String(on),
              })
            }
          />
          <Label htmlFor={`${id}:push`} className="text-[13px]">
            Push
          </Label>
        </span>
      </div>
    </li>
  );
}

function ScopePicker({ schoolId, scope }: { schoolId: string; scope: string }) {
  const { submit, busy } = useInlineAction(`scope:${schoolId}`);
  return (
    <ToggleGroup
      type="single"
      value={scope}
      disabled={busy}
      onValueChange={(value) => {
        if (value) submit({ intent: "set-scope", schoolId, scope: value });
      }}
      className="flex flex-wrap justify-start"
      aria-label="How much of this school you hear"
    >
      {SCOPES.map((o) => (
        <ToggleGroupItem key={o.value} value={o.value} size="sm">
          {o.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

function Section({
  title,
  intro,
  rows,
  emailsOff,
  children,
}: {
  title: string;
  intro?: string;
  rows: NotificationSetting[];
  emailsOff: boolean;
  children?: React.ReactNode;
}) {
  if (rows.length === 0 && !children) return null;
  return (
    <SectionFrame title={title} intro={intro} top={children}>
      {rows.length ? (
        <ul className="m-0 list-none p-0">
          {rows.map((s) => (
            <KindRow
              key={`${s.kind}:${s.school_id ?? "all"}`}
              s={s}
              emailsOff={emailsOff}
            />
          ))}
        </ul>
      ) : null}
    </SectionFrame>
  );
}

/** A section's card: its title, its line, then what it holds. */
function SectionFrame({
  title,
  intro,
  top,
  children,
}: {
  title: string;
  intro?: string;
  /** Above the rows: a school's "how much you hear". */
  top?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <section className={cn(ACCOUNT_CARD, "flex flex-col gap-5 p-6")}>
      <div className="flex flex-col gap-1">
        <h2 className="m-0 font-display text-[19px] font-bold tracking-tight">
          {title}
        </h2>
        {intro ? <p className="m-0 text-[14px] text-ink-3">{intro}</p> : null}
      </div>
      {top}
      {children}
    </section>
  );
}

/** A row's frame, shared with its skeleton. */
const ROW =
  "flex flex-col gap-3 border-t border-line py-4 first:border-t-0 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between";

/** The sections' words, in the page's order. */
const SECTIONS = [
  { audience: "learner", title: "Your pass and your school" },
  { audience: "account", title: "Invitations" },
  { audience: "staff", title: "The console" },
] as const;
const SCHOOL_INTRO = "How much of this school you hear, then each kind.";

/**
 * The kinds a section lists, as the database picks them
 * (`private.my_notification_settings`): the audience's live kinds (the
 * code's list is the live one), a school's only for the person's role in
 * it, the console's only for staff, ordered by category then key.
 */
function heldKinds(
  audience: Audience,
  role?: string,
): { key: string; label: string; description: string }[] {
  return KINDS.filter(
    (k) =>
      k.audience === audience &&
      (audience !== "school" || (k.roles ?? []).some((r) => r === role)),
  ).sort(
    (a, b) =>
      a.category.localeCompare(b.category) || a.key.localeCompare(b.key),
  );
}

/** A kind's row before its switches are read: its words, two switches' places. */
function KindRowSkeleton({
  label,
  description,
}: {
  label: string;
  description: string;
}) {
  return (
    <li className={ROW}>
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="text-[15px] font-semibold">{label}</span>
        <span className="text-[13.5px] text-ink-3">{description}</span>
      </div>
      <div className="flex shrink-0 items-center gap-4">
        {["In the app", "Email", "Push"].map((word) => (
          <span key={word} className="flex items-center gap-2">
            <Skeleton className="h-7 w-14 rounded-full bg-line" />
            <span className="text-[13px] leading-none font-medium">{word}</span>
          </span>
        ))}
      </div>
    </li>
  );
}

/**
 * The page while the switches stream: every section and row it will have,
 * their words drawn for real (the kinds are code), and only the switches
 * and a school's "how much you hear" as skeletons.
 */
function SettingsSkeleton({
  schools,
  staff,
}: {
  schools: { id: string; name: string; role: string }[];
  staff: boolean;
}) {
  const list = (rows: ReturnType<typeof heldKinds>) =>
    rows.length ? (
      <ul aria-hidden className="m-0 list-none p-0">
        {rows.map((k) => (
          <KindRowSkeleton
            key={k.key}
            label={k.label}
            description={k.description}
          />
        ))}
      </ul>
    ) : null;
  return (
    <SkeletonGroup label="Loading your settings" className="contents">
      <SectionFrame title="Emails" intro={EMAILS_INTRO}>
        <div
          aria-hidden
          className="flex items-center justify-between gap-4 rounded-2xl border border-line px-4 py-3.5"
        >
          <span className="text-[15px] font-semibold">
            Emails from DriveRush
          </span>
          <Skeleton className="h-7 w-14 rounded-full bg-line" />
        </div>
      </SectionFrame>
      {schools.map((school) => (
        <SectionFrame
          key={school.id}
          title={school.name}
          intro={SCHOOL_INTRO}
          top={
            <ToggleGroup
              type="single"
              disabled
              aria-hidden
              className="flex flex-wrap justify-start"
            >
              {SCOPES.map((o) => (
                <ToggleGroupItem
                  key={o.value}
                  value={o.value}
                  size="sm"
                  className="dr-skeleton border-transparent bg-line text-transparent disabled:opacity-100"
                >
                  {o.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          }
        >
          {list(heldKinds("school", school.role))}
        </SectionFrame>
      ))}
      {SECTIONS.filter((s) => s.audience !== "staff" || staff).map((s) => {
        const rows = heldKinds(s.audience);
        return rows.length ? (
          <SectionFrame key={s.audience} title={s.title}>
            {list(rows)}
          </SectionFrame>
        ) : null;
      })}
    </SkeletonGroup>
  );
}

const EMAILS_INTRO =
  "Turn this off and DriveRush stops emailing you: notifications, reminders and invites. Sign-in codes still come when you ask for one, and a school's owner still gets emails about its bank and its agreement.";

/** The one switch for every email (owner, 2026-12-21). */
function EmailsCard({ emailsOff }: { emailsOff: boolean }) {
  const { submit, busy } = useInlineAction("emails");
  return (
    <SectionFrame title="Emails" intro={EMAILS_INTRO}>
      <div className="flex items-center justify-between gap-4 rounded-2xl border border-line px-4 py-3.5">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span id="all-emails-label" className="text-[15px] font-semibold">
            Emails from DriveRush
          </span>
          <span className="text-[13.5px] text-ink-3">
            {emailsOff
              ? "Off. You still see everything in the app."
              : "On. Choose which ones below."}
          </span>
        </div>
        <Switch
          id="all-emails"
          aria-labelledby="all-emails-label"
          checked={!emailsOff}
          disabled={busy}
          onCheckedChange={(on) =>
            submit({ intent: "set-emails", on: String(on) })
          }
        />
      </div>
    </SectionFrame>
  );
}

/** The sections, once the switches are read. */
function SettingsSections({
  settings,
  emailsOff,
  schools,
}: {
  settings: NotificationSetting[];
  emailsOff: boolean;
  schools: { id: string; name: string; notifyScope: string }[];
}) {
  const mine = (audience: string) =>
    settings.filter((s) => s.audience === audience && !s.school_id);
  return (
    <>
      <EmailsCard emailsOff={emailsOff} />
      {schools.map((school) => (
        <Section
          key={school.id}
          title={school.name}
          intro={SCHOOL_INTRO}
          rows={settings.filter((s) => s.school_id === school.id)}
          emailsOff={emailsOff}
        >
          <ScopePicker schoolId={school.id} scope={school.notifyScope} />
        </Section>
      ))}
      {SECTIONS.map((s) => (
        <Section
          key={s.audience}
          title={s.title}
          rows={mine(s.audience)}
          emailsOff={emailsOff}
        />
      ))}
    </>
  );
}

export default function NotificationSettings({
  loaderData,
}: Route.ComponentProps) {
  const title = (
    <>
      Notification <em>settings</em>
    </>
  );
  if (!loaderData.signedIn) {
    return (
      <AccountPage>
        <AccountSignIn
          title={title}
          body="Sign in to choose what you hear about."
        />
      </AccountPage>
    );
  }
  const { settings, schools, staff } = loaderData;
  return (
    <AccountPage>
      <PageHero
        size="md"
        title={title}
        lede="Choose what you hear about."
        actions={
          <Button asChild variant="paper" className="rounded-full px-6">
            <Link to="/account/notifications">All notifications</Link>
          </Button>
        }
      />
      <AccountColumn width="wide">
        <PushOptIn surface="settings" variant="row" />
        <Streamed
          resolve={settings}
          fallback={<SettingsSkeleton schools={schools} staff={staff} />}
        >
          {({ rows, emailsOff }) => (
            <SettingsSections
              settings={rows}
              emailsOff={emailsOff}
              schools={schools}
            />
          )}
        </Streamed>
      </AccountColumn>
    </AccountPage>
  );
}
