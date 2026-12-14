import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { HabitPerformance } from "../../../shared/types/analytics";

interface HabitPerformanceChartProps {
  habits: HabitPerformance[];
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

export function HabitPerformanceChart({ habits }: HabitPerformanceChartProps) {
  const data = habits.map((habit) => ({
    name: habit.name.length > 12 ? `${habit.name.slice(0, 12)}…` : habit.name,
    percentual: habit.percentage,
    realizacoes: habit.completions,
  }));

  return (
    <div className="h-48 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 8, right: 16, bottom: 0, left: 8 }}
        >
          <CartesianGrid
            strokeDasharray="3 3"
            stroke="var(--color-border)"
            horizontal={false}
          />
          <XAxis
            type="number"
            domain={[0, 100]}
            tickLine={false}
            axisLine={false}
            tick={TICK_PROPS}
          />
          <YAxis
            type="category"
            dataKey="name"
            tickLine={false}
            axisLine={false}
            width={92}
            tick={TICK_PROPS}
          />
          <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: "var(--color-overlay)" }} />
          <Bar dataKey="percentual" fill="var(--color-success)" radius={[0, 4, 4, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
