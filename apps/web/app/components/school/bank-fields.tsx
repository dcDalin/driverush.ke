/**
 * A Kenyan bank account's three fields (bank, account number, account name),
 * for a form whose schema has them: the owner's bank request and the staff
 * console's checked bank. Rendered inside that form's ServerFormProvider.
 *
 * The bank is picked from Paystack's own list, searched as they type
 * (`/api/paystack-banks`); a Kenyan bank has no branches at Paystack. No
 * one can check a Kenyan account number (Paystack resolves them only in
 * Nigeria and Ghana), so `BankCheck` shows what will be sent before it
 * goes (`ModalForm`'s `check`).
 */
import {
  Alert,
  AlertBody,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/ui/alert";
import {
  AsyncSearchableSelectField,
  InputField,
} from "@workspace/ui/components/ui/forms/server";
import { href } from "react-router";

import { tidyAccountNumber } from "~/schemas/billing";

export function BankFields({
  disabled,
  onBank,
}: {
  disabled: boolean;
  /** The picked bank's name, for `BankCheck`. */
  onBank: (name: string) => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <AsyncSearchableSelectField
        name="bankCode"
        label="Bank"
        href={href("/api/paystack-banks")}
        fetcherKey="paystack-banks"
        minLength={0}
        placeholder="Pick the bank"
        searchPlaceholder="Search banks"
        notFoundPlaceholder="No bank by that name. Call DriveRush."
        disabled={disabled}
        onPicked={(item) => onBank(item.label)}
      />
      <InputField
        name="accountNumber"
        label="Account number"
        description="Spaces are fine."
        disabled={disabled}
        inputProps={{ inputMode: "numeric", autoComplete: "off" }}
      />
      <InputField
        name="accountName"
        label="Account name"
        description="As on the bank letter."
        disabled={disabled}
        inputProps={{ autoComplete: "organization" }}
      />
    </div>
  );
}

/** "0123454321" as "0123 4543 21": easier to read against a bank letter. */
function groupedAccountNumber(raw: string): string {
  return tidyAccountNumber(raw).replace(/(.{4})(?=.)/g, "$1 ");
}

/** What will be sent, in full, for the person to check against their letter. */
export function BankCheck({
  bankName,
  accountNumber,
  accountName,
}: {
  bankName: string;
  accountNumber: string;
  accountName: string;
}) {
  return (
    <div className="flex flex-col gap-3">
      <dl className="grid gap-3 rounded-2xl border-2 border-line bg-surface p-4">
        <div className="flex flex-col gap-0.5">
          <dt className="text-xs font-semibold text-ink-3">Bank</dt>
          <dd className="font-semibold text-ink">{bankName || "The bank"}</dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="text-xs font-semibold text-ink-3">Account number</dt>
          <dd className="font-money text-xl tracking-wide text-ink">
            {groupedAccountNumber(accountNumber)}
          </dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="text-xs font-semibold text-ink-3">Account name</dt>
          <dd className="font-semibold text-ink">{accountName.trim()}</dd>
        </div>
      </dl>
      <Alert variant="warn">
        <AlertBody>
          <AlertTitle>Check it against your bank letter</AlertTitle>
          <AlertDescription>
            Paystack can't check Kenyan account numbers, so one wrong digit
            sends money to the wrong place. Edit it if anything is off.
          </AlertDescription>
        </AlertBody>
      </Alert>
    </div>
  );
}
