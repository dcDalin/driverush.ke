/**
 * `/school/:schoolId/agreement`: the school's deal with DriveRush (owner,
 * 2026-12-03), for its owner and admins. The deal in force in plain words
 * (the same as the email and the PDF: `~emails/deal-words.ts`), one set to
 * start later, every deal before it, "I accept" for the owner (one
 * tap, `acknowledge-deal`), a printable page (`agreement.css`) and the PDF
 * (`agreement.pdf`). No loader: the frame read the deals (`useSchool`).
 */
import "./agreement.css";

import {
  Alert,
  AlertBody,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/ui/alert";
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/ui/card";
import { Money } from "@workspace/ui/components/ui/money";
import { Link } from "react-router";

import { PageHeader, Section } from "~/components/console/shell";
import { DealFacts, DealHistory } from "~/components/school/deal";
import type { SchoolDeal } from "~/database/billing/deals";
import { requireUser } from "~/lib/auth/require.server";
import { useInlineAction } from "~/lib/forms/use-inline-action";
import {
  agreementTitle,
  currentDeal,
  daySaid,
  dealLines,
  exampleLine,
  keepsSaid,
  kesSaid,
  momentSaid,
  percentSaid,
  upcomingDeal,
} from "~/lib/payments/deal";
import { schoolAction } from "~/lib/school/action.server";
import { schoolPath } from "~/lib/school/nav";
import { useSchool } from "~/lib/school/use-school";
import { DEAL_PERCENT_DEFAULT, SCHOOL_MIN_PRICE_KES } from "~/schemas/billing";

import type { Route } from "./+types/agreement";

export function meta() {
  return [
    { title: "Agreement | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export async function action({ request, params }: Route.ActionArgs) {
  const context = await requireUser(request);
  return schoolAction(context, params.schoolId, request);
}

export default function SchoolAgreement() {
  const d = useSchool();
  const deal = currentDeal(d.deals);
  const next = upcomingDeal(d.deals);
  const minPrice = d.passInfo?.min_price_kes ?? SCHOOL_MIN_PRICE_KES;
  const isOwner = d.role === "owner";
  return (
    <>
      <PageHeader
        title="Agreement"
        description="Your deal with DriveRush: the percentage of each pass a student buys through you that DriveRush keeps, and for how long."
        actions={
          deal ? (
            <div className="flex flex-wrap gap-2 print:hidden">
              <Button asChild size="sm" variant="paper">
                <a
                  href={schoolPath(d.school.id, "agreement.pdf")}
                  download
                  data-testid="agreement-pdf"
                >
                  Download PDF
                </a>
              </Button>
              <Button
                size="sm"
                variant="paper"
                type="button"
                onClick={() => window.print()}
              >
                Print
              </Button>
            </div>
          ) : null
        }
      />
      <div className="flex flex-col gap-10">
        {deal ? (
          <DealCard
            schoolId={d.school.id}
            schoolName={d.school.name}
            deal={deal}
            minPriceKes={minPrice}
            priceKes={d.passInfo?.price_kes ?? null}
            isOwner={isOwner}
          />
        ) : (
          <p className="m-0 text-[15px] text-ink-2">
            DriveRush has not set a deal for {d.school.name} yet. Until it does,
            DriveRush keeps{" "}
            {percentSaid(d.passInfo?.driverush_percent ?? DEAL_PERCENT_DEFAULT)}{" "}
            of each pass.
          </p>
        )}
        {next ? (
          <Alert className="print:hidden">
            <AlertBody>
              <AlertTitle>
                A new deal starts {daySaid(next.starts_on)}
              </AlertTitle>
              <AlertDescription>
                From then DriveRush keeps{" "}
                {keepsSaid(next.driverush_percent, next.live_percent)}, until{" "}
                {daySaid(next.ends_on)}. Accept it before then to keep adding
                students on that day.
              </AlertDescription>
              <div className="mt-3">
                <ReadIt schoolId={d.school.id} deal={next} isOwner={isOwner} />
              </div>
            </AlertBody>
          </Alert>
        ) : null}
        {d.passInfo?.price_below_min ? (
          <Alert className="print:hidden">
            <AlertBody>
              <AlertTitle>Your price is below your minimum</AlertTitle>
              <AlertDescription>
                You charge <Money>{kesSaid(d.passInfo.price_kes)}</Money>, below{" "}
                <Money>{kesSaid(d.passInfo.min_price_kes)}</Money>. Learners
                cannot pay through you until{" "}
                {isOwner ? "you set" : "your school's owner sets"} a new price.{" "}
                {isOwner ? (
                  <Link
                    to={schoolPath(d.school.id, "passes/price")}
                    className="font-semibold text-ink underline"
                  >
                    Change your price
                  </Link>
                ) : null}
              </AlertDescription>
            </AlertBody>
          </Alert>
        ) : null}
        {d.deals.length > 1 || next ? (
          <div className="print:hidden">
            <Section
              title="Every deal"
              description="Each change is a new deal, sent to the owner by email with the agreement."
            >
              <DealHistory deals={d.deals} />
            </Section>
          </div>
        ) : null}
      </div>
    </>
  );
}

function DealCard({
  schoolId,
  schoolName,
  deal,
  minPriceKes,
  priceKes,
  isOwner,
}: {
  schoolId: string;
  schoolName: string;
  deal: SchoolDeal;
  minPriceKes: number;
  priceKes: number | null;
  isOwner: boolean;
}) {
  const lines = dealLines({
    school: schoolName,
    percent: deal.driverush_percent,
    livePercent: deal.live_percent,
    minPriceKes,
    startsOn: deal.starts_on,
    endsOn: deal.ends_on,
    note: deal.note,
  });
  const example = exampleLine(
    deal.driverush_percent,
    priceKes,
    deal.live_percent,
  );
  return (
    <Card className="agreement-print">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          {agreementTitle(schoolName)}
          {deal.acknowledged_at ? (
            <Badge variant="green" className="print:hidden">
              accepted
            </Badge>
          ) : null}
        </CardTitle>
        <CardDescription>
          Set by DriveRush on {momentSaid(deal.created_at)}.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <DealFacts deal={deal} minPriceKes={minPriceKes} />
        <div className="flex flex-col gap-3 text-[15px] leading-relaxed text-ink-2">
          {[...lines, ...(example ? [example] : [])].map((line) => (
            <p key={line} className="m-0">
              {line}
            </p>
          ))}
        </div>
        <ReadIt schoolId={schoolId} deal={deal} isOwner={isOwner} />
      </CardContent>
    </Card>
  );
}

/**
 * The owner's "I accept" (owner, 2026-12-11: until the deal in force is
 * accepted the school takes no new students); everyone else sees whether
 * they have.
 */
function ReadIt({
  schoolId,
  deal,
  isOwner,
}: {
  schoolId: string;
  deal: SchoolDeal;
  isOwner: boolean;
}) {
  const read = useInlineAction(
    `deal:${deal.id}`,
    schoolPath(schoolId, "agreement"),
  );
  if (deal.acknowledged_at) {
    return (
      <p className="m-0 text-[14px] text-ink-3">
        {isOwner ? "You accepted it" : "The owner accepted it"} on{" "}
        {momentSaid(deal.acknowledged_at)}.
      </p>
    );
  }
  if (!isOwner) {
    return (
      <p className="m-0 text-[14px] text-ink-3">
        Your school's owner has not accepted it yet. Until they do, the school
        cannot add or take new students.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2 print:hidden">
      <Button
        type="button"
        variant="rush"
        className="self-start"
        isLoading={read.busy}
        onClick={() =>
          read.submit({ intent: "acknowledge-deal", dealId: deal.id })
        }
      >
        I accept
      </Button>
      <p className="m-0 text-[13px] text-ink-3">
        Until you accept it, you cannot add or take new students. Questions?
        Reply to the email it came in.
      </p>
    </div>
  );
}
