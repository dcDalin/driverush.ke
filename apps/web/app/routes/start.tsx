/**
 * `/start`: the page the ads send people to (owner, 2026-12-06). One
 * picture of the real board, one headline, the offer (the su's live price
 * on the month pass, read in the browser since the page is prerendered),
 * one main button to make an account and get the pass, and a quiet way to
 * try the free levels first. Not in the sitemap, not indexed: it is the ads'
 * landing, the same for everyone.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  ArrowRightIcon,
  CheckIcon,
} from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { Money } from "@workspace/ui/components/ui/money";
import { Link } from "react-router";

import { kes } from "~/components/account/pass-offers";
import { CourseCover } from "~/components/course/course-cover";
import { PageHero } from "~/components/page/page-hero";
import { analytics } from "~/lib/analytics";
import { signUpHref } from "~/lib/auth/hrefs";
import { COURSE_LEVELS } from "~/lib/board/curriculum";
import { usePassOffer } from "~/lib/pass/use-pass-offer";
import { SIGN_COUNT } from "~/lib/road-signs";
import { pageMeta } from "~/lib/site";

const TITLE = "Pass the Model Town Board on your phone";
const DESCRIPTION =
  "Practise the NTSA Model Town Board on a real 3D table, with lessons that teach every move. Start today.";

export function meta() {
  return [
    ...pageMeta({ title: TITLE, description: DESCRIPTION, path: "/start" }),
    { name: "robots", content: "noindex" },
  ];
}

const POINTS = [
  `All ${COURSE_LEVELS.length} board levels on a real 3D table, with lessons for every move`,
  `Mock tests like the NTSA's, ${SIGN_COUNT} road signs and the whole theory course`,
  "On any phone, by M-Pesa. A month at a time, no subscription",
];

export default function Start() {
  const offer = usePassOffer();
  return (
    <main className="flex flex-col pb-16">
      <PageHero
        eyebrow="For your NTSA test"
        title={
          <>
            Pass the Model Town Board. <em>On your phone.</em>
          </>
        }
        lede="The board your driving school tests you on, in 3D: every level taught, then practised, until you can do it with the examiner watching."
        actions={
          <div className="flex w-full max-w-sm flex-col items-center gap-3">
            {offer ? (
              <p className="m-0 text-[15px] text-ink-2" data-start-offer>
                <strong className="font-semibold text-ink">
                  {offer.offer_label}:
                </strong>{" "}
                your first month for{" "}
                <strong className="font-semibold text-ink">
                  <Money>{kes(offer.price_kes)}</Money>
                </strong>{" "}
                <s>
                  <Money>{kes(offer.list_price_kes)}</Money>
                </s>
              </p>
            ) : null}
            <Button asChild variant="rush" size="xl">
              <Link
                to={signUpHref("/pass")}
                onClick={() =>
                  analytics.startCtaClicked({ cta: "pass", offer: !!offer })
                }
              >
                {offer ? (
                  <>
                    Start for <Money>{kes(offer.price_kes)}</Money>
                  </>
                ) : (
                  "Start the full course"
                )}
                <Icon icon={ArrowRightIcon} size={18} />
              </Link>
            </Button>
            <Button asChild variant="quiet">
              <Link
                to={signUpHref("/model-town-board")}
                onClick={() =>
                  analytics.startCtaClicked({
                    cta: "free_levels",
                    offer: !!offer,
                  })
                }
              >
                Try the free levels first
              </Link>
            </Button>
          </div>
        }
      >
        <div className="mt-10 w-full max-w-3xl overflow-hidden rounded-3xl border border-line shadow-[0_3px_0_0_var(--color-paper-lip)]">
          <CourseCover
            course="board"
            view="banner"
            priority
            className="aspect-[1200/630]"
          />
        </div>
      </PageHero>
      <ul className="m-0 mx-auto flex w-full max-w-xl list-none flex-col gap-3 px-5 sm:px-9">
        {POINTS.map((point) => (
          <li
            key={point}
            className="flex items-start gap-2.5 text-[16px] leading-snug text-ink"
          >
            <Icon
              icon={CheckIcon}
              size={18}
              className="mt-0.5 shrink-0 text-success-strong"
            />
            {point}
          </li>
        ))}
      </ul>
    </main>
  );
}
