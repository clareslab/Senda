import type { DayOption } from "../../shared/lib/dates";

interface WeekStripProps {
  days: DayOption[];
  selectedIso: string;
  onSelect: (iso: string) => void;
}

export function WeekStrip({ days, selectedIso, onSelect }: WeekStripProps) {
  return (
    <ul
      aria-label="Faixa de sete dias"
      className="flex snap-x gap-2 overflow-x-auto pb-1"
    >
      {days.map((day) => {
        const isSelected = day.iso === selectedIso;

        return (
          <li key={day.iso} className="snap-start">
            <button
              type="button"
              onClick={() => onSelect(day.iso)}
              aria-pressed={isSelected}
              aria-label={`${day.weekdayLong}, ${day.dayNumber} de ${day.monthShort}`}
              className={`flex min-h-16 w-14 flex-col items-center justify-center gap-0.5 rounded-control border text-sm transition-colors ${isSelected ? "border-transparent bg-accent text-accent-content" : "border-border/60 bg-surface-elevated text-content-muted"}`}
            >
              <span className="text-[0.7rem] font-medium uppercase">
                {day.weekdayShort}
              </span>
              <span className="text-base font-semibold">{day.dayNumber}</span>
              {day.isToday ? (
                <span
                  className={`text-[0.65rem] font-semibold ${isSelected ? "text-accent-content" : "text-link"}`}
                >
                  hoje
                </span>
              ) : (
                <span className="text-[0.65rem] opacity-0">hoje</span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
