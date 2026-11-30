/**
 * The ways to pay on /pass, each one form posting to the page's action: a
 * learner's own pass, a pass through a school (one that invited them, one
 * they are enrolled with, or the one whose code they typed), and 30 more days
 * on their own pass. Paying sends them to Paystack's page.
 */
import { HoneypotInputs } from "remix-utils/honeypot/react";

import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import { SelectField, ServerFormProvider } from "~/components/ui/forms/server";
import { useServerForm } from "~/lib/forms/use-server-form";
import { BuyPassSchema } from "~/schemas/billing";

/** "KES 1,000", or "KES 1,947.50" when there are cents (earnings net of
 * Paystack's fee), never "KES 1,947.5". */
export const kes = (n: number) =>
  `KES ${n.toLocaleString("en-KE", Number.isInteger(n) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function PayForm({
  formKey,
  values,
  label,
  branches,
}: {
  formKey: string;
  values:
    | { plan: "learner_pass" | "learner_extension"; level?: string }
    | {
        plan: "school_pass";
        linkId: string;
        schoolCode: string;
        branchId: string;
        level?: string;
      };
  label: string;
  /** A school with more than one branch: the learner picks theirs. */
  branches?: { id: string; name: string }[];
}) {
  const { methods, fetcher, formRef, busy } = useServerForm({
    schema: BuyPassSchema,
    key: formKey,
    defaultValues: { intent: "buy" as const, level: "", ...values },
  });
  return (
    <ServerFormProvider methods={methods}>
      <fetcher.Form
        ref={formRef}
        method="post"
        onSubmit={methods.handleSubmit}
        noValidate
        className="flex flex-col gap-3 sm:flex-row sm:items-end"
      >
        <HoneypotInputs />
        {branches && branches.length > 1 && (
          <SelectField
            name="branchId"
            label="Your branch"
            placeholder="Pick your branch"
            disabled={busy}
            triggerClassName="w-full sm:w-56"
            options={branches.map((b) => ({ label: b.name, value: b.id }))}
          />
        )}
        <Button type="submit" variant="rush" isLoading={busy}>
          {label}
        </Button>
      </fetcher.Form>
    </ServerFormProvider>
  );
}

export function OwnPass({
  price,
  days,
  level,
  renewFrom,
}: {
  price: number;
  days: number;
  level?: string;
  /** Their own pass runs: the new one starts when it ends. */
  renewFrom?: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {renewFrom ? "Renew your own pass" : "On your own"}
        </CardTitle>
        <CardDescription>
          {kes(price)} once, for {days} days
          {renewFrom ? `, from ${renewFrom}` : ""}. No subscription.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <PayForm
          formKey="buy-own"
          label={`Pay ${kes(price)}`}
          values={{ plan: "learner_pass", level }}
        />
      </CardContent>
    </Card>
  );
}

export function SchoolPass({
  schoolName,
  code,
  price,
  days,
  linkId,
  branchId,
  branchName,
  branches,
  level,
  renewFrom,
  featured,
}: {
  schoolName: string;
  code: string;
  price: number;
  days: number;
  /** The learner's invite or enrolment with this school. */
  linkId?: string;
  branchId?: string;
  branchName?: string;
  branches?: { id: string; name: string }[];
  level?: string;
  /** Their pass with this school runs: the new one starts when it ends. */
  renewFrom?: string;
  /** The school the learner came to pay (its invite). */
  featured?: boolean;
}) {
  const only = branches?.length === 1 ? branches[0]?.id : undefined;
  return (
    <Card className={featured ? "border-2 border-ink" : undefined}>
      <CardHeader>
        <CardTitle>
          {renewFrom ? `Renew ${schoolName}` : `Through ${schoolName}`}
        </CardTitle>
        <CardDescription>
          {kes(price)} once, for {days} days
          {renewFrom ? ` more, from ${renewFrom}` : ""}
          {branchName ? `, at ${branchName}` : ""}.{" "}
          {renewFrom
            ? "Same progress, same school."
            : `Paying joins you to ${schoolName} and the board wears their cars. ${schoolName} sees your board progress on this pass, your practice time, your road signs and your NTSA test date.`}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <PayForm
          formKey={`buy-school:${linkId ?? code}:${branchId ?? ""}`}
          label={`Pay ${kes(price)}`}
          branches={branchId ? undefined : branches}
          values={{
            plan: "school_pass",
            linkId: linkId ?? "",
            schoolCode: linkId ? "" : code,
            branchId: branchId ?? only ?? "",
            level,
          }}
        />
      </CardContent>
    </Card>
  );
}

export function MoreDays({
  price,
  days,
  level,
}: {
  price: number;
  days: number;
  level?: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{days} more days</CardTitle>
        <CardDescription>
          {kes(price)}, added to your own pass after it ends. For a test date
          that moved, or another try.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <PayForm
          formKey="buy-more"
          label={`Add ${days} days for ${kes(price)}`}
          values={{ plan: "learner_extension", level }}
        />
      </CardContent>
    </Card>
  );
}
