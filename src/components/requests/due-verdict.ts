/**
 * Only what the badge reads.
 *
 * Structural rather than `RequestRow`, so the list row and the richer detail
 * payload — whose `requester` is a different shape — can both be passed
 * without one of them being widened to satisfy a component that never looks
 * at that field.
 */
export interface Deadline {
  dueAt: string | null;
  status?: string;
  completedAt?: string | null;
  /** `overrunMs` — working time past the budget, sent for a `breached` clock. */
  slaClock?: {
    state: string;
    /** The deadline is a date the requester asked for; a pause does not move it. */
    dueFixed?: boolean | null;
    overrunMs?: number | null;
    paused?: { budgetMs: number; remainingMs: number; started: boolean } | null;
  } | null;
}

/** What the badge says, worked out apart from how it is drawn. */
export type DueVerdict =
  | { kind: "none" }
  | { kind: "paused" }
  | { kind: "waiting"; budgetMs: number }
  | { kind: "paused_left"; leftMs: number }
  | { kind: "paused_over"; overMs: number }
  | { kind: "on_time" }
  | { kind: "late"; workMs: number | null }
  | { kind: "late_workdays"; days: number }
  | { kind: "overdue"; byMs: number }
  | { kind: "due_in"; inMs: number };

const FINISHED = new Set(["completed", "closed", "rejected"]);
const DAY_MS = 86_400_000;
const BANGKOK_MS = 7 * 3_600_000;

/** Bangkok calendar day number, so a 23:59 deadline and a 10:00 finish compare by date. */
function bangkokDay(iso: string): number {
  return Math.floor((Date.parse(iso) + BANGKOK_MS) / DAY_MS);
}

/** Mon–Fri days after the due date up to and including the finish date. */
export function workdaysLate(dueAt: string, completedAt: string): number {
  let days = 0;
  for (let day = bangkokDay(dueAt) + 1; day <= bangkokDay(completedAt); day++) {
    const weekday = new Date(day * DAY_MS).getUTCDay();
    if (weekday !== 0 && weekday !== 6) days++;
  }
  return days;
}

/**
 * Phase 3 (plan table, 14 Dec 2026). A finished request never counts against
 * today: a clock's verdict is read as the SLA engine stored it, and an imported
 * request with no clock is measured from its due date to its finish.
 */
export function dueVerdict(row: Deadline, now: number): DueVerdict {
  const clock = row.slaClock;
  // A fixed deadline comes whether the work is parked or not, so it reads as a running one.
  if (clock?.state === "paused" && !clock.dueFixed) return pausedVerdict(clock.paused);
  if (clock?.state === "met") return { kind: "on_time" };
  if (clock?.state === "breached") return { kind: "late", workMs: clock.overrunMs ?? null };
  if (clock?.state === "cancelled" || row.status === "cancelled" || !row.dueAt) {
    return { kind: "none" };
  }

  if (!clock && row.status && FINISHED.has(row.status)) {
    if (!row.completedAt) return { kind: "none" };
    const days = workdaysLate(row.dueAt, row.completedAt);
    return days > 0 ? { kind: "late_workdays", days } : { kind: "on_time" };
  }

  const due = Date.parse(row.dueAt);
  return due < now ? { kind: "overdue", byMs: now - due } : { kind: "due_in", inMs: due - now };
}

/**
 * A stopped clock still shows what it owes, as Jira shows a paused SLA: green
 * while budget is left, red once it ran out before the stop, grey before
 * anyone picked the work up. No budget figure → the bare word.
 */
function pausedVerdict(
  paused: { budgetMs: number; remainingMs: number; started: boolean } | null | undefined,
): DueVerdict {
  if (!paused) return { kind: "paused" };
  if (!paused.started) return { kind: "waiting", budgetMs: paused.budgetMs };
  return paused.remainingMs < 0
    ? { kind: "paused_over", overMs: -paused.remainingMs }
    : { kind: "paused_left", leftMs: paused.remainingMs };
}
