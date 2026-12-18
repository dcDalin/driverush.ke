/**
 * `/pass?invite=<link>` (owner, 2026-12-11): a learner the school invited
 * came to pay that school, nothing else. So the page is the school and one
 * button: its logo, "Join <school>", its tagline, the price, three lines of
 * what they get, and Pay. No compare card, no own pass, no other ways in
 * (DriveRush never competes with a school for its own learner, 2026-12-06).
 *
 * A pass with the school that still runs says when they can renew instead of
 * a button; a released learner whose pass still runs rejoins free (`rejoin`,
 * drawn by the page).
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { CheckIcon } from "@workspace/ui/components/icons/icons";
import {
  Card,
  CardContent,
  CardHeader,
} from "@workspace/ui/components/ui/card";
import { Money } from "@workspace/ui/components/ui/money";
import type * as React from "react";

import { kes, PayForm, SelfEnrolNote } from "~/components/account/pass-offers";
import { COURSE_LEVELS } from "~/lib/board/curriculum";

/** What the invite page shows of the school, beyond its offer. */
export type InvitedSchool = {
  logo: { src: string; width: number; height: number } | null;
  tagline: string | null;
  town: string | null;
};

/** The school's logo on a white tile (logos are drawn for light ground). */
function SchoolMark({
  name,
  logo,
}: {
  name: string;
  logo: InvitedSchool["logo"];
}) {
  return (
    <span className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-white p-2 shadow-[0_3px_0_0_var(--color-paper-lip)] ring-1 ring-line sm:size-20 sm:rounded-3xl sm:p-2.5">
      {logo ? (
        <img
          src={logo.src}
          width={logo.width}
          height={logo.height}
          alt={`${name} logo`}
          className="max-h-full max-w-full object-contain"
          crossOrigin="anonymous"
        />
      ) : (
        <span
          aria-hidden
          className="font-display text-[28px] font-bold text-neutral-900"
        >
          {name.trim().charAt(0).toUpperCase()}
        </span>
      )}
    </span>
  );
}

/** The school's header: logo, "Join <school>", where, its tagline. */
export function SchoolInviteHeader({
  schoolName,
  school,
  branchName,
  lede,
  verb = "Join",
}: {
  /** "Join", or "Renew with" for a school they are enrolled with. */
  verb?: string;
  schoolName: string;
  school: InvitedSchool | null;
  branchName?: string;
  /** Overrides the tagline (renewing, rejoining). */
  lede?: React.ReactNode;
}) {
  const where = [branchName, school?.town]
    .filter((part, i, all) => part && all.indexOf(part) === i)
    .join(", ");
  return (
    <header className="mx-auto flex w-full max-w-xl flex-col items-center px-5 pt-3 pb-5 text-center sm:px-9 sm:pt-12 sm:pb-8">
      <SchoolMark name={schoolName} logo={school?.logo ?? null} />
      {where ? (
        <p className="m-0 mt-3 text-[12.5px] font-semibold tracking-wider text-ink-3 uppercase">
          {where}
        </p>
      ) : null}
      <h1 className="m-0 mt-1 max-w-[20ch] font-headline text-[clamp(30px,6vw,48px)]/[1.06] font-normal tracking-tight text-balance text-ink [&_em]:text-rush [&_em]:italic">
        {verb} <em>{schoolName}</em>
      </h1>
      <p className="m-0 mt-2 max-w-[34rem] text-[16px] leading-relaxed text-pretty text-ink-3 sm:text-[18px]">
        {lede ??
          school?.tagline ??
          "Your driving school practises with you on DriveRush."}
      </p>
    </header>
  );
}

/** The one card: the price, what they get, and Pay. */
export function SchoolInvitePass({
  schoolName,
  price,
  selfEnrolFee,
  linkId,
  branchId,
  level,
  runsTo,
}: {
  schoolName: string;
  price: number;
  selfEnrolFee: number;
  linkId: string;
  branchId: string;
  level?: string;
  /** Their pass with this school still runs: they renew from that day. */
  runsTo?: string;
}) {
  const total = price + selfEnrolFee;
  const gets = [
    `All ${COURSE_LEVELS.length} board levels, the mocks, theory and road signs`,
    "Practise between lessons, any time",
    `${schoolName} sees your progress and NTSA test date`,
  ];
  return (
    <Card className="gap-4 rounded-3xl border-rush/70 pb-5 shadow-[0_3px_0_0_var(--color-paper-lip)] ring-4 ring-rush/10">
      <CardHeader className="gap-1 px-5 pt-5 sm:px-6 sm:pt-6">
        <p className="m-0 flex items-baseline gap-2 font-display text-[34px] leading-none font-bold tracking-tight text-ink tabular-nums">
          <Money>{kes(total)}</Money>
          <span className="font-sans text-[16px] font-medium tracking-normal text-ink-3">
            a month
          </span>
        </p>
        {selfEnrolFee > 0 ? (
          <SelfEnrolNote
            schoolName={schoolName}
            price={price}
            fee={selfEnrolFee}
          />
        ) : null}
      </CardHeader>
      <CardContent className="flex flex-col gap-4 px-5 sm:px-6">
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {gets.map((line) => (
            <li
              key={line}
              className="flex items-start gap-2.5 text-[15px] leading-snug text-ink-2"
            >
              <Icon
                icon={CheckIcon}
                size={16}
                className="mt-0.5 shrink-0 text-success-strong"
              />
              {line}
            </li>
          ))}
        </ul>
        {runsTo ? (
          <p className="m-0 rounded-2xl border border-line bg-surface px-4 py-3 text-[14.5px] leading-relaxed text-ink-2">
            Your {schoolName} pass runs to {runsTo}. You can renew from that
            day.
          </p>
        ) : (
          <div className="flex flex-col gap-2.5">
            <PayForm
              formKey={`buy-school:${linkId}:${branchId}`}
              label={
                <>
                  Pay <Money>{kes(total)}</Money>
                </>
              }
              lead
              valueKes={total}
              values={{
                plan: "school_pass",
                linkId,
                schoolCode: "",
                branchId,
                level,
              }}
            />
            <p className="m-0 text-center text-[13.5px] leading-relaxed text-pretty text-ink-3">
              M-Pesa or card. Once, for a month. No subscription.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
