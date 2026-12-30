import { ChevronRight } from "lucide-react";

/** Folds the `<details className="group">` it heads. */
export function Summary({
  hint,
  children,
}: {
  readonly hint?: string;
  readonly children: string;
}) {
  return (
    <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 font-medium text-[var(--app-primary)] md:min-h-0 [&::-webkit-details-marker]:hidden">
      <ChevronRight
        size={16}
        aria-hidden
        className="transition-transform group-open:rotate-90"
      />
      {children}
      {hint && (
        <span className="ms-1 font-normal text-[var(--app-text-secondary)]">
          {hint}
        </span>
      )}
    </summary>
  );
}
