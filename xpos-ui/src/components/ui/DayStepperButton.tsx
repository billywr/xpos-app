import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/utils/cn";
import { getDayOffsetLabel } from "@/utils/formatDate";

export interface DayStepperButtonProps {
  /** Number of days back from Today (0 = Today, 1 = Yesterday, ...). */
  dayOffset: number;
  /** Whether this preset control is currently active/selected. */
  selected: boolean;
  /** Called when the user steps backward one day. */
  onPrevDay: () => void;
  /** Called when the user steps forward one day (disabled when dayOffset <= 0). */
  onNextDay: () => void;
  /** Called when the user clicks the center label to select/reset to Today. */
  onSelectToday: () => void;
  className?: string;
}

/**
 * Fixed-width segmented control (< Today >) for stepping back and forward one day at a time up to Today.
 */
export function DayStepperButton({
  dayOffset,
  selected,
  onPrevDay,
  onNextDay,
  onSelectToday,
  className,
}: DayStepperButtonProps) {
  const isToday = dayOffset <= 0;
  const stepButtonClass = selected
    ? "bg-black/25 text-white hover:bg-black/40 active:bg-black/50 border-black/15 dark:bg-black/35 dark:hover:bg-black/50 dark:border-white/20"
    : "bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900 border-slate-200 dark:bg-slate-700 dark:text-slate-300 dark:hover:bg-slate-600 dark:hover:text-white dark:border-slate-600";

  return (
    <div
      className={cn(
        "inline-flex w-[132px] shrink-0 items-center justify-between overflow-hidden rounded-lg border transition-colors",
        selected
          ? "border-primary-600 bg-primary-600 text-white shadow-sm dark:border-primary-500 dark:bg-primary-500"
          : "border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
        className
      )}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onPrevDay();
        }}
        title="Previous day (yesterday, day before...)"
        aria-label="Previous day"
        className={cn(
          "flex h-7 w-6 shrink-0 items-center justify-center border-r transition-colors",
          stepButtonClass
        )}
      >
        <ChevronLeft className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        onClick={onSelectToday}
        className={cn(
          "flex h-7 min-w-0 flex-1 items-center justify-center px-1 text-center text-xs font-semibold whitespace-nowrap transition-colors",
          selected
            ? "hover:bg-black/10 dark:hover:bg-white/10"
            : "hover:bg-slate-50 hover:text-slate-900 dark:hover:bg-slate-700/50 dark:hover:text-white"
        )}
      >
        <span className="truncate">{getDayOffsetLabel(dayOffset)}</span>
      </button>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onNextDay();
        }}
        disabled={isToday}
        title={!isToday ? "Next day" : undefined}
        aria-label="Next day"
        className={cn(
          "flex h-7 w-6 shrink-0 items-center justify-center border-l transition-colors",
          stepButtonClass,
          isToday && "pointer-events-none opacity-25"
        )}
      >
        <ChevronRight className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
