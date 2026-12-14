import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { PointsHistoryEntry } from "../../../shared/types/gamification";

interface PointsEvolutionChartProps {
  entries: PointsHistoryEntry[];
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

function formatDate(value: string): string {
  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) {
    return "";
  }

  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "UTC",
    day: "2-digit",
    month: "2-digit",
  }).format(parsed);
}

export function PointsEvolutionChart({ entries }: PointsEvolutionChartProps) {
  const chronological = [...entries].sort((left, right) => left.id - right.id);
  const data: { data: string; pontos: number }[] = [];
  let accumulated = 0;

  for (const entry of chronological) {
    accumulated += entry.points;
    data.push({ data: formatDate(entry.createdAt), pontos: accumulated });
  }

  if (data.length === 0) {
    return (
      <p className="text-sm text-content-muted">
        Registre hábitos para acompanhar a evolução da pontuação.
      </p>
    );
  }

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
            dataKey="data"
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
          <Tooltip contentStyle={TOOLTIP_STYLE} />
          <Line
            type="monotone"
            dataKey="pontos"
            stroke="var(--color-success)"
            strokeWidth={2}
            dot={{ r: 3, fill: "var(--color-success)" }}
            activeDot={{ r: 5 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
