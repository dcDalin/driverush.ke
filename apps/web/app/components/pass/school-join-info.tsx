/**
 * What joining a driving school on DriveRush means, under "Find my school"
 * on /pass (owner, 2026-12-05): what the school sees and never sees, that
 * leaving keeps the pass, and the self-enrolment fee for a learner the
 * school did not bring, with how to avoid it.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  CheckIcon,
  InfoIcon,
  LockIcon,
  WalletIcon,
} from "@workspace/ui/components/icons/icons";
import { Money } from "@workspace/ui/components/ui/money";

import { kes } from "~/components/account/pass-offers";

const SEES = [
  "Your board on this pass: the levels you passed, your mock tests and where you are stuck",
  "Your practice time, your road signs and your theory scores",
  "Your NTSA test date and result",
  "Your name and username, even if your profile is private",
];

const NEVER = [
  "Your own pass's progress, or your progress with another school",
  "How you paid",
];

export function SchoolJoinInfo({ fee }: { fee: number }) {
  return (
    <section
      aria-labelledby="school-join-info"
      className="flex flex-col gap-4 border-t border-line pt-4 text-[14.5px] leading-relaxed text-ink-2"
    >
      <h3
        id="school-join-info"
        className="m-0 font-display text-[16px] font-bold tracking-tight text-ink"
      >
        What your school sees
      </h3>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {SEES.map((line) => (
          <li key={line} className="flex gap-2.5">
            <Icon
              icon={CheckIcon}
              size={18}
              className="mt-0.5 shrink-0 text-success-strong"
            />
            <span>{line}</span>
          </li>
        ))}
        {NEVER.map((line) => (
          <li key={line} className="flex gap-2.5">
            <Icon
              icon={LockIcon}
              size={18}
              className="mt-0.5 shrink-0 text-ink-3"
            />
            <span>
              <span className="sr-only">Never: </span>
              {line}
            </span>
          </li>
        ))}
      </ul>
      <p className="m-0 flex gap-2.5">
        <Icon
          icon={InfoIcon}
          size={18}
          className="mt-0.5 shrink-0 text-ink-3"
        />
        <span>
          Your board wears the school&apos;s cars. If the school lets you go,
          you keep your pass to its last day.
        </span>
      </p>
      {fee > 0 && (
        <p className="m-0 flex gap-2.5 rounded-2xl border border-warning-line bg-warning-soft px-4 py-3 text-warning-strong">
          <Icon icon={WalletIcon} size={18} className="mt-0.5 shrink-0" />
          <span>
            <strong className="font-semibold">
              Joining by yourself costs <Money>{kes(fee)}</Money> more.
            </strong>{" "}
            A school you find here didn&apos;t bring you, so DriveRush adds{" "}
            <Money>{kes(fee)}</Money> to each pass. Ask your school to add you
            on DriveRush (they need your email) and you pay only their price.
          </span>
        </p>
      )}
    </section>
  );
}
