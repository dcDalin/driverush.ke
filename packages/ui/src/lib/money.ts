/**
 * Shillings as people read them: whole shillings plain ("KES 1,000"), cents
 * only when there are some ("KES 684.50"). Ledger amounts carry cents
 * (Paystack's fees are fractions of a shilling).
 */
export function money(n: number): string {
  const cents = Math.round(n * 100) % 100 !== 0;
  return `KES ${n.toLocaleString("en-KE", {
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

/** A plain number for a CSV cell: two decimals, no grouping. */
export function amount(n: number): string {
  return (Math.round(n * 100) / 100).toFixed(2);
}
