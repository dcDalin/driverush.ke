/**
 * `/console/finance/payouts/record`: a payout an earlier Paystack business
 * made, copied from its dashboard by DriveRush su (owner, 2026-12-15), a
 * modal over the payouts. Who it paid (a school or DriveRush), the
 * business, Paystack's payout number, its day and amount, and the payments
 * it paid out (its transactions' references). Posted as an imported payout
 * is: from "due from Paystack" to the bank, checked against those payments.
 */
import {
  InputField,
  SelectField,
  TextareaField,
} from "@workspace/ui/components/ui/forms/server";
import { useLocation, useRouteLoaderData } from "react-router";
import { HoneypotInputs } from "remix-utils/honeypot/react";

import { ModalForm, useCloseTo } from "~/components/console/route-modal";
import { requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";
import { useServerForm } from "~/lib/forms/use-server-form";
import { today } from "~/lib/ledger/dates";
import { OlderPayoutSchema } from "~/schemas/ledger";

import type { Route } from "./+types/finance-payout-record";
import type { loader as payoutsLoader } from "./finance-payouts";

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData());
}

/** The business DriveRush used before 2142058 (tables/paystack_businesses.sql). */
const OLDER_BUSINESS = "1556840";

export default function FinancePayoutRecord() {
  const { search } = useLocation();
  const closeTo = useCloseTo(`/console/finance/payouts${search}`);
  const payouts = useRouteLoaderData<typeof payoutsLoader>(
    "routes/console/finance-payouts",
  );
  const due = payouts && !("gated" in payouts) ? payouts.olderDue : [];
  // Who still waits for a payout first; DriveRush is always there.
  const payees = [
    { value: "driverush", label: "DriveRush" },
    ...[
      ...new Map(
        due
          .filter((d) => d.school_id)
          .map((d) => [d.school_id!, d.school ?? "A school"]),
      ),
    ].map(([value, label]) => ({ value, label })),
  ];
  const form = useServerForm({
    schema: OlderPayoutSchema,
    key: "record-older-payout",
    action: "/console/finance/payouts/record",
    defaultValues: {
      intent: "record-older-payout",
      payee: payees[1]?.value ?? "driverush",
      business: OLDER_BUSINESS,
      paystackId: "",
      date: today(),
      amount: "",
      references: "",
    },
  });
  const payee = form.methods.watch("payee");
  const waiting = due
    .filter((d) =>
      payee === "driverush" ? d.payee === "driverush" : d.school_id === payee,
    )
    .map((d) => d.reference);
  return (
    <ModalForm
      form={form}
      here="/console/finance/payouts/record"
      closeTo={closeTo}
      label="Payouts"
      size="md"
      title="Record an older payout"
      description="Copy it from the earlier business's Paystack dashboard. It goes in the books as paid to the bank, checked against the payments it paid out."
      submit="Record the payout"
    >
      <HoneypotInputs />
      <SelectField name="payee" label="Paid to" options={payees} />
      <SelectField
        name="business"
        label="Paystack business"
        options={[
          {
            value: OLDER_BUSINESS,
            label: `${OLDER_BUSINESS} (before 15 Dec 2026)`,
          },
        ]}
      />
      <InputField
        name="paystackId"
        label="Paystack's payout number"
        inputProps={{ inputMode: "numeric", placeholder: "12850624" }}
      />
      <InputField
        name="date"
        label="Paid on"
        inputProps={{ type: "date", max: today() }}
      />
      <InputField
        name="amount"
        label="Amount paid (KES)"
        inputProps={{ inputMode: "decimal", placeholder: "63.50" }}
      />
      <TextareaField
        name="references"
        label="The payments it paid out"
        description={
          waiting.length
            ? `Their references, one a line. Waiting for this payee: ${waiting.join(", ")}`
            : "Their references (dr_...), one a line."
        }
        textareaProps={{ rows: 3, placeholder: "dr_6902ed86..." }}
      />
    </ModalForm>
  );
}
