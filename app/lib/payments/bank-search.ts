/**
 * The bank picker's search (`/api/paystack-banks?q=`). Paystack spells some
 * banks with spaces and symbols an owner never types ("I & M Bank Kenya
 * Ltd" for "I&M"), so names and what was typed are compared as letters and
 * digits only. Banks whose name starts with it come first, then the rest,
 * each by name. Typed nothing (or only symbols): every bank.
 */

export type Bank = { name: string; code: string };

/** Lower-case letters and digits only: "I & M Bank" is "imbank". */
export function bankSearchKey(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

export function matchBanks<T extends Bank>(
  banks: readonly T[],
  q: string,
): T[] {
  const byName = [...banks].sort((a, b) => a.name.localeCompare(b.name));
  const key = bankSearchKey(q);
  if (!key) return byName;
  const starts: T[] = [];
  const holds: T[] = [];
  for (const bank of byName) {
    const name = bankSearchKey(bank.name);
    if (name.startsWith(key)) starts.push(bank);
    else if (name.includes(key)) holds.push(bank);
  }
  return [...starts, ...holds];
}
