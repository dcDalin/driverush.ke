/**
 * Learners active a day and minutes practised, over the period (Recharts,
 * shadcn's chart style: house colour tokens, a quiet grid, a tooltip).
 * Loaded only when Insights opens (`React.lazy`), so no other page carries
 * the chart library.
 */
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { kenyaDates } from "~/lib/kenya-dates";

const DAY = kenyaDates({
  day: "numeric",
  month: "short",
});

export default function DailyChart({
  points,
}: {
  points: { day: string; active: number; signups: number; minutes: number }[];
}) {
  return (
    <div className="h-56 w-full sm:h-64">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={points}
          margin={{ top: 8, right: 8, bottom: 0, left: -16 }}
        >
          <defs>
            <linearGradient id="active-fill" x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor="var(--color-rush)"
                stopOpacity={0.35}
              />
              <stop
                offset="100%"
                stopColor="var(--color-rush)"
                stopOpacity={0.02}
              />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="var(--color-line)" vertical={false} />
          <XAxis
            dataKey="day"
            tickFormatter={(d: string) => DAY.format(new Date(d))}
            tick={{ fill: "var(--color-ink-3)", fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            minTickGap={24}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fill: "var(--color-ink-3)", fontSize: 11 }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            labelFormatter={(d) => DAY.format(new Date(String(d)))}
            contentStyle={{
              background: "var(--color-surface)",
              border: "1px solid var(--color-line)",
              borderRadius: 10,
              fontSize: 13,
            }}
          />
          <Area
            type="monotone"
            dataKey="active"
            name="Learners active"
            stroke="var(--color-rush)"
            strokeWidth={2}
            fill="url(#active-fill)"
          />
          <Area
            type="monotone"
            dataKey="signups"
            name="Sign-ups"
            stroke="var(--color-ink-3)"
            strokeWidth={1.5}
            fill="transparent"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
