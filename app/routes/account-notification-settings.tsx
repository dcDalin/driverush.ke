/**
 * `/account/notifications/settings` (owner, 2026-11-30): what the signed-in
 * person hears, so it never gets too busy. For each school they run: how
 * much of it (everything, my branches and the students I added, or
 * nothing), then each kind with an In the app and an Email switch. Then
 * their own kinds (as a learner, team invites) and, for staff, the
 * console's. Each switch saves at once (`useInlineAction`).
 */
import { data, Link } from "react-router";
import { z } from "zod";

import { SiteNav } from "~/components/brand/site-nav";
import { NeedsSignIn } from "~/components/school/signed-out";
import { Button } from "~/components/ui/button";
import { Label } from "~/components/ui/label";
import { Switch } from "~/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "~/components/ui/toggle-group";
import {
  myNotificationSettings,
  type NotificationSetting,
  setNotificationPreference,
  setNotificationScope,
} from "~/database/notifications";
import { listMySchools } from "~/database/schools/queries";
import { privatePage } from "~/lib/auth/private-page.server";
import { getRequestClient, requireUser } from "~/lib/auth/require.server";
import { formFields } from "~/lib/forms/form-intent";
import { dataWithError } from "~/lib/forms/toast.server";
import { useInlineAction } from "~/lib/forms/use-inline-action";
import { IdSchema } from "~/schemas/fields";

import type { Route } from "./+types/account-notification-settings";

export function meta() {
  return [
    { title: "Notification settings | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

/** About one person: never kept by a cache. */
export const middleware: Route.MiddlewareFunction[] = [privatePage];

export async function loader({ request }: Route.LoaderArgs) {
  const { supabase, headers, caller } = await getRequestClient(request);
  if (!caller.signedIn) return data({ signedIn: false as const }, { headers });
  const [settings, schools] = await Promise.all([
    myNotificationSettings(supabase),
    listMySchools(supabase),
  ]);
  return data({ signedIn: true as const, settings, schools }, { headers });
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
    intent: z.literal("set-scope"),
    schoolId: IdSchema,
    scope: z.enum(["all", "mine", "none"]),
  }),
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
      : await setNotificationScope(supabase, v.schoolId, v.scope);
  if (result.error)
    return dataWithError({ ok: false as const }, result.error, { headers });
  return data({ ok: true as const }, { headers });
}

const SCOPES = [
  { value: "all", label: "Everything" },
  { value: "mine", label: "My branches and students" },
  { value: "none", label: "Nothing" },
] as const;

function KindRow({ s }: { s: NotificationSetting }) {
  const id = `${s.kind}:${s.school_id ?? "all"}`;
  const { pending, submit } = useInlineAction(`pref:${id}`);
  const busy = pending !== null;
  const save = (inApp: boolean, email: boolean) =>
    submit({
      intent: "set-pref",
      kind: s.kind,
      ...(s.school_id ? { schoolId: s.school_id } : {}),
      inApp: String(inApp),
      email: String(email),
    });
  return (
    <li className="flex flex-col gap-2 border-t border-line py-3 first:border-t-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 flex-col">
        <span className="text-[14px] font-semibold">{s.label}</span>
        <span className="text-[13px] text-ink-3">{s.description}</span>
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
            checked={s.email}
            disabled={busy}
            onCheckedChange={(on) => save(s.in_app, on)}
          />
          <Label htmlFor={`${id}:email`} className="text-[13px]">
            Email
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
  children,
}: {
  title: string;
  intro?: string;
  rows: NotificationSetting[];
  children?: React.ReactNode;
}) {
  if (rows.length === 0 && !children) return null;
  return (
    <section className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4">
      <div className="flex flex-col gap-1">
        <h2 className="m-0 font-display text-[18px] font-bold tracking-tight">
          {title}
        </h2>
        {intro ? <p className="m-0 text-[13px] text-ink-3">{intro}</p> : null}
      </div>
      {children}
      {rows.length ? (
        <ul className="m-0 list-none p-0">
          {rows.map((s) => (
            <KindRow key={`${s.kind}:${s.school_id ?? "all"}`} s={s} />
          ))}
        </ul>
      ) : null}
    </section>
  );
}

export default function NotificationSettings({
  loaderData,
}: Route.ComponentProps) {
  if (!loaderData.signedIn) {
    return (
      <>
        <SiteNav />
        <main className="mx-auto min-h-screen w-full max-w-2xl px-5 pb-24 text-ink sm:px-9">
          <NeedsSignIn
            title="Notification settings"
            body="Sign in to choose what you hear about."
          />
        </main>
      </>
    );
  }
  const { settings, schools } = loaderData;
  const mine = (audience: string) =>
    settings.filter((s) => s.audience === audience && !s.school_id);
  return (
    <>
      <SiteNav />
      <main className="mx-auto min-h-screen w-full max-w-2xl px-5 pb-24 text-ink sm:px-9">
        <div className="flex flex-col gap-5 py-10">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="m-0 font-display text-[28px] font-bold tracking-tight">
              Notification settings
            </h1>
            <Button asChild variant="paper" size="sm">
              <Link to="/account/notifications">All notifications</Link>
            </Button>
          </div>
          {schools.map((school) => (
            <Section
              key={school.id}
              title={school.name}
              intro="How much of this school you hear, then each kind."
              rows={settings.filter((s) => s.school_id === school.id)}
            >
              <ScopePicker schoolId={school.id} scope={school.notifyScope} />
            </Section>
          ))}
          <Section title="Your pass and your school" rows={mine("learner")} />
          <Section title="Invitations" rows={mine("account")} />
          <Section title="The console" rows={mine("staff")} />
        </div>
      </main>
    </>
  );
}
