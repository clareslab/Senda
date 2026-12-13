interface ProgressBarProps {
  percentage: number;
  label: string;
  tone?: "accent" | "success";
}

export function ProgressBar({
  percentage,
  label,
  tone = "accent",
}: ProgressBarProps) {
  const bounded = Math.min(100, Math.max(0, percentage));
  const toneClass = tone === "success" ? "bg-success" : "bg-accent";

  return (
    <div
      className="h-2 w-full overflow-hidden rounded-full bg-accent/15"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={bounded}
    >
      <div
        className={`h-full rounded-full transition-[width] ${toneClass}`}
        style={{ width: `${bounded}%` }}
      />
    </div>
  );
}
