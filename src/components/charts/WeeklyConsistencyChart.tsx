import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { PeriodAnalytics } from "../../../shared/types/analytics";

interface WeeklyConsistencyChartProps {
  weeks: PeriodAnalytics[];
}

const TOOLTIP_STYLE = {
  backgroundColor: "var(--color-surface-elevated)",
  border: "1px solid var(--color-border)",
  borderRadius: "0.75rem",
  fontSize: "0.75rem",
};

const TICK_PROPS = {
  fontSize: 10,
  fill: "var(--color-content-muted)",
} as const;

function formatPeriod(period: string): string {
  const [, month, day] = period.split("-");

  return `${day}/${month}`;
}

export function WeeklyConsistencyChart({ weeks }: WeeklyConsistencyChartProps) {
  const data = weeks.map((week) => ({
    semana: formatPeriod(week.period),
    percentual: week.percentage,
    realizacoes: week.completions,
  }));

  return (
    <div className="h-48 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
          <CartesianGrid
            strokeDasharray="3 3"
            stroke="var(--color-border)"
            vertical={false}
          />
          <XAxis
            dataKey="semana"
            tickLine={false}
            axisLine={false}
            tick={TICK_PROPS}
            interval="preserveStartEnd"
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={34}
            domain={[0, 100]}
            tick={TICK_PROPS}
          />
          <Tooltip contentStyle={TOOLTIP_STYLE} />
          <Line
            type="monotone"
            dataKey="percentual"
            stroke="var(--color-accent)"
            strokeWidth={2}
            dot={{ r: 3, fill: "var(--color-accent)" }}
            activeDot={{ r: 5 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
