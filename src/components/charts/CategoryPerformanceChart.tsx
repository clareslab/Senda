import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

import type { CategoryPerformance } from "../../../shared/types/analytics";

interface CategoryPerformanceChartProps {
  categories: CategoryPerformance[];
}

const TOOLTIP_STYLE = {
  backgroundColor: "var(--color-surface-elevated)",
  border: "1px solid var(--color-border)",
  borderRadius: "0.75rem",
  fontSize: "0.75rem",
};

const COLORS = [
  "var(--color-accent)",
  "var(--color-success)",
  "var(--color-warning)",
  "var(--color-danger)",
  "var(--color-content-subtle)",
];

export function CategoryPerformanceChart({
  categories,
}: CategoryPerformanceChartProps) {
  const data = categories.map((category) => ({
    name: category.categoryName,
    value: category.completions,
    percentual: category.percentage,
  }));

  return (
    <div className="h-48 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Tooltip contentStyle={TOOLTIP_STYLE} />
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            innerRadius={44}
            outerRadius={72}
            paddingAngle={2}
            stroke="var(--color-surface-elevated)"
          >
            {data.map((entry, index) => (
              <Cell
                key={entry.name}
                fill={COLORS[index % COLORS.length]}
              />
            ))}
          </Pie>
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
