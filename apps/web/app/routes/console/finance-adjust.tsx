/**
 * `/console/finance/journal/adjust`: an adjusting entry by hand (DriveRush
 * su), a modal over the journal: one book, one day (never in a closed
 * month), a debit account, a credit account, the amount, and why. The books
 * keep the reason and who posted it.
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
import { AdjustmentSchema } from "~/schemas/ledger";

import type { Route } from "./+types/finance-adjust";
import type { loader as journalLoader } from "./finance-journal";

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData());
}

/** DriveRush's chart and a school's (supabase/schemas/ledger/functions/ledger_core.sql). */
const PLATFORM_CODES = [
  ["1010", "Bank"],
  ["1020", "Paystack balance"],
  ["2010", "Unearned pass revenue"],
  ["3010", "Retained earnings"],
  ["4010", "Pass revenue"],
  ["4020", "Platform fees"],
  ["4090", "Refunds"],
  ["5010", "Payment processing fees"],
  ["5020", "Chargebacks and disputes"],
] as const;
const SCHOOL_CODES = [
  ["1010", "Paid to your bank"],
  ["1020", "Due from Paystack"],
  ["4010", "Pass sales"],
  ["4090", "Refunds and chargebacks"],
  ["5010", "DriveRush fee"],
  ["5020", "Paystack fees"],
] as const;

export default function FinanceAdjust() {
  const { search } = useLocation();
  const closeTo = useCloseTo(`/console/finance/journal${search}`);
  const journal = useRouteLoaderData<typeof journalLoader>(
    "routes/console/finance-journal",
  );
  const books = journal && !("gated" in journal) ? journal.books : [];
  const bookId =
    (journal && !("gated" in journal) && journal.bookId) || books[0]?.id || "";
  const form = useServerForm({
    schema: AdjustmentSchema,
    key: "post-adjustment",
    action: "/console/finance/journal/adjust",
    defaultValues: {
      intent: "post-adjustment",
      bookId,
      date: today(),
      memo: "",
      debitCode: "",
      creditCode: "",
      amount: "",
    },
  });
  const chosen = books.find((b) => b.id === form.methods.watch("bookId"));
  const codes = (chosen?.school_id ? SCHOOL_CODES : PLATFORM_CODES).map(
    ([value, name]) => ({
      value,
      label: `${value} ${name}`,
    }),
  );
  return (
    <ModalForm
      form={form}
      here="/console/finance/journal/adjust"
      closeTo={closeTo}
      label="Journal"
      size="md"
      title="Adjusting entry"
      description="A debit and a credit of the same amount, with the reason. To undo an entry, reverse it instead."
      submit="Post the entry"
    >
      <HoneypotInputs />
      <SelectField
        name="bookId"
        label="Book"
        options={books.map((b) => ({ value: b.id, label: b.name }))}
      />
      <InputField
        name="date"
        label="Date"
        inputProps={{ type: "date", max: today() }}
      />
      <SelectField name="debitCode" label="Debit" options={codes} />
      <SelectField name="creditCode" label="Credit" options={codes} />
      <InputField
        name="amount"
        label="Amount (KES)"
        inputProps={{ inputMode: "decimal", placeholder: "300.00" }}
      />
      <TextareaField name="memo" label="Why" textareaProps={{ rows: 3 }} />
    </ModalForm>
  );
}
