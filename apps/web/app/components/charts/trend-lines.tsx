/**
 * One measure over 12 months, a line per customer category (unit
 * economics, owner 2026-12-10): ARPA, churn, CAC or MRR, learners against
 * schools on one axis (the same unit), a crosshair and a tooltip. Recharts
 * in shadcn's chart style (house tokens, a quiet grid). Loaded only when
 * Unit economics opens (`React.lazy`). Month labels come in already
 * written (the page writes them the same on server and phone).
 */
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export type TrendSeries = {
  key: string;
  label: string;
  /** A colour token, e.g. var(--color-rush). */
  color: string;
  dashed?: boolean;
};

export type TrendPoint = { key: string; short: string; long: string } & Record<
  string,
  number | string | null
>;

export default function TrendLines({
  points,
  series,
  format,
  axis,
  money = false,
}: {
  points: TrendPoint[];
  series: TrendSeries[];
  format: (n: number) => string;
  /** A shorter writing for the axis ticks. */
  axis?: (n: number) => string;
  /** The values are shillings: ticks and readout in the money font. */
  money?: boolean;
}) {
  const figures = money ? "var(--font-money)" : undefined;
  return (
    <div className="h-44 w-full sm:h-48">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={points}
          margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
        >
          <CartesianGrid stroke="var(--color-line)" vertical={false} />
          <XAxis
            dataKey="short"
            tick={{ fill: "var(--color-ink-3)", fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            minTickGap={16}
          />
          <YAxis
            width={56}
            tick={{
              fill: "var(--color-ink-3)",
              fontSize: 11,
              fontFamily: figures,
            }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(n: number) => (axis ?? format)(n)}
          />
          <Tooltip
            cursor={{ stroke: "var(--color-ink-3)", strokeDasharray: "3 3" }}
            labelFormatter={(_, payload) =>
              String(
                (payload?.[0]?.payload as TrendPoint | undefined)?.long ?? "",
              )
            }
            formatter={(value, name) => [
              typeof value === "number" ? format(value) : "–",
              name,
            ]}
            contentStyle={{
              background: "var(--color-surface)",
              border: "1px solid var(--color-line)",
              borderRadius: 10,
              fontSize: 13,
              color: "var(--color-ink)",
            }}
            itemStyle={{ fontFamily: figures }}
          />
          {series.map((s) => (
            <Line
              key={s.key}
              type="monotone"
              dataKey={s.key}
              name={s.label}
              stroke={s.color}
              strokeWidth={2}
              strokeDasharray={s.dashed ? "5 4" : undefined}
              dot={false}
              activeDot={{
                r: 4,
                strokeWidth: 2,
                stroke: "var(--color-surface)",
              }}
              connectNulls
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
