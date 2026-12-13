import { Loader2 } from "lucide-react";
import { cn } from "@/utils/cn";

export interface LoadingIndicatorProps {
  /** Sentence-case loading message (defaults to "Loading..."). */
  message?: string;
  /** "inline" for headers/toolbars, "centered" for page/section body. */
  variant?: "inline" | "centered";
  size?: "sm" | "md";
  className?: string;
}

/**
 * Small spinner with a sentence-case loading message so pages never appear blank while loading.
 */
export function LoadingIndicator({
  message = "Loading...",
  variant = "inline",
  size = "sm",
  className,
}: LoadingIndicatorProps) {
  const iconSize = size === "sm" ? "h-4 w-4" : "h-6 w-6";
  const textSize = size === "sm" ? "text-xs sm:text-sm" : "text-sm";

  if (variant === "centered") {
    return (
      <div
        role="status"
        aria-live="polite"
        className={cn(
          "flex min-h-[40vh] flex-col items-center justify-center gap-2.5 p-6 text-slate-600 dark:text-slate-300",
          className
        )}
      >
        <Loader2 className={cn(iconSize, "animate-spin text-primary-600 dark:text-primary-400")} />
        <span className={cn(textSize, "font-medium")}>{message}</span>
      </div>
    );
  }

  return (
    <span
      role="status"
      aria-live="polite"
      className={cn(
        "inline-flex items-center gap-2 text-slate-600 dark:text-slate-300",
        textSize,
        className
      )}
    >
      <Loader2 className={cn(iconSize, "shrink-0 animate-spin text-primary-600 dark:text-primary-400")} />
      <span className="font-medium">{message}</span>
    </span>
  );
}
