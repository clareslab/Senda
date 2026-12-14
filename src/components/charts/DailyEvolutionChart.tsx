import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { DailyAnalytics } from "../../../shared/types/analytics";

interface DailyEvolutionChartProps {
  days: DailyAnalytics[];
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

export function DailyEvolutionChart({ days }: DailyEvolutionChartProps) {
  const data = days.map((day) => ({
    dia: day.date.slice(8, 10),
    realizadas: day.completed,
    previstas: day.scheduled,
  }));

  return (
    <div className="h-48 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
          <CartesianGrid
            strokeDasharray="3 3"
            stroke="var(--color-border)"
            vertical={false}
          />
          <XAxis
            dataKey="dia"
            tickLine={false}
            axisLine={false}
            tick={TICK_PROPS}
            interval="preserveStartEnd"
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={34}
            allowDecimals={false}
            tick={TICK_PROPS}
          />
          <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: "var(--color-overlay)" }} />
          <Bar dataKey="previstas" fill="var(--color-border)" radius={[4, 4, 0, 0]} />
          <Bar dataKey="realizadas" fill="var(--color-accent)" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
