import type { ReactNode } from "react";

/**
 * One bordered surface; its sections are divided by a hairline, not by more boxes.
 * It is a container: what is inside lays out by the panel's width, not the window's,
 * because the chat panel and the menu both change how wide the content is.
 */
export function Panel({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`@container min-w-0 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] ${className}`}
    >
      {children}
    </div>
  );
}

export function Section({
  id,
  title,
  extra,
  children,
}: {
  id: string;
  title: string;
  /** Sits at the right of the heading — the section's one action or its state. */
  extra?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="border-t border-[var(--app-border-soft)] px-5 py-4 first:border-t-0 @max-lg:px-4"
    >
      <div className="mb-1.5 flex min-h-8 items-center justify-between gap-3">
        <h2 id={id} className="m-0 text-[15px] font-semibold">
          {title}
        </h2>
        {extra}
      </div>
      {children}
    </section>
  );
}

/** Label on the left, value on the right; the label moves above on a narrow panel. */
export function Ledger({ children }: { children: ReactNode }) {
  return <dl className="m-0">{children}</dl>;
}

export function LedgerRow({
  label,
  children,
}: {
  label: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-1 gap-x-3 border-t border-[var(--app-border-soft)] py-1.5 first:border-t-0 @lg:grid-cols-[148px_minmax(0,1fr)]">
      <dt className="text-[13px] leading-[22px] text-gray-500">{label}</dt>
      <dd className="m-0 flex min-w-0 flex-wrap items-center gap-1.5 [overflow-wrap:anywhere]">
        {children}
      </dd>
    </div>
  );
}
