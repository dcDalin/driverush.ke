/**
 * Who is still paying, by the month they first paid (unit economics, owner
 * 2026-12-10): a row a cohort, a cell for each month on, shaded by the
 * share still paying (one hue, light to dark). A month not reached yet is
 * left empty. A real table, so a screen reader reads it as one.
 */
import { cn } from "@workspace/ui/lib/utils";

export type CohortRow = {
  key: string;
  label: string;
  size: number;
  /** Realised money per account so far. */
  perAccount: string;
  retained: (number | null)[];
};

export function CohortGrid({
  rows,
  caption,
  className,
}: {
  rows: CohortRow[];
  caption: string;
  className?: string;
}) {
  const width = Math.max(0, ...rows.map((r) => r.retained.length));
  return (
    <div
      className={cn(
        "overflow-x-auto rounded-3xl border border-line bg-surface p-4 shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-5",
        className,
      )}
    >
      <table className="w-full border-separate border-spacing-[3px] text-[13px] tabular-nums">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="text-[12px] text-ink-3">
            <th scope="col" className="text-left font-medium">
              First paid
            </th>
            <th scope="col" className="text-right font-medium">
              Size
            </th>
            {Array.from({ length: width }, (_, i) => (
              <th key={i} scope="col" className="min-w-11 font-medium">
                {i === 0 ? "Month 0" : `+${i}`}
              </th>
            ))}
            <th scope="col" className="text-right font-medium">
              Earned each
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <th
                scope="row"
                className="pr-2 text-left font-semibold whitespace-nowrap"
              >
                {r.label}
              </th>
              <td className="pr-2 text-right text-ink-2">{r.size}</td>
              {Array.from({ length: width }, (_, i) => {
                const v = r.retained[i];
                if (v === null || v === undefined || r.size === 0) {
                  return <td key={i} className="rounded-md bg-paper-2/40" />;
                }
                const share = v / r.size;
                return (
                  <td
                    key={i}
                    className={cn(
                      "rounded-md px-1 py-1.5 text-center",
                      share >= 0.55 ? "text-white" : "text-ink",
                    )}
                    style={{
                      background: `color-mix(in oklab, var(--color-plate-blue) ${Math.round(8 + share * 92)}%, var(--color-surface))`,
                    }}
                    title={`${v} of ${r.size} still paying`}
                  >
                    {Math.round(share * 100)}%
                  </td>
                );
              })}
              <td className="pl-2 text-right font-money whitespace-nowrap text-ink-2">
                {r.perAccount}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
