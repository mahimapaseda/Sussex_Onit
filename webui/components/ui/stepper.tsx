import { cn } from "@/lib/utils";
import { Check } from "lucide-react";

export type Step = { id: string; label: string };

/** Progress indicator. Steps before `current` show as done; steps with errors are flagged. */
export function Stepper({
  steps,
  current,
  onSelect,
  errorSteps = [],
}: {
  steps: Step[];
  current: number;
  onSelect?: (i: number) => void;
  errorSteps?: string[];
}) {
  return (
    <nav aria-label="Progress">
      <ol className="flex flex-wrap gap-2 sm:gap-0">
        {steps.map((s, i) => {
          const done = i < current;
          const active = i === current;
          const hasError = errorSteps.includes(s.id);
          return (
            <li key={s.id} className="flex flex-1 items-center sm:min-w-0">
              <button
                type="button"
                onClick={() => onSelect?.(i)}
                aria-current={active ? "step" : undefined}
                className={cn(
                  "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-surface-2",
                  active && "bg-brand-soft",
                )}
              >
                <span
                  className={cn(
                    "flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold",
                    hasError
                      ? "border-danger bg-danger-soft text-danger"
                      : done
                        ? "border-ok bg-ok-soft text-ok"
                        : active
                          ? "border-brand bg-brand text-brand-fg"
                          : "border-line text-muted",
                  )}
                >
                  {hasError ? "!" : done ? <Check aria-hidden className="size-4" /> : i + 1}
                </span>
                <span className={cn("font-medium", active ? "text-brand-soft-fg" : "text-fg")}>
                  {s.label}
                  {hasError && <span className="sr-only"> (has errors)</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
