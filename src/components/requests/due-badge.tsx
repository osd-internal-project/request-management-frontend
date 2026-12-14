"use client";

import { useState } from "react";
import { Tag } from "antd";
import Text from "antd/es/typography/Text";
import { messages } from "@/lib/messages";
import { dueVerdict, type Deadline } from "./due-verdict";

/** "3 ชม." / "2 วัน" — the granularity the mockup shows. */
export function humanGap(ms: number): string {
  const hours = Math.floor(ms / 3_600_000);
  if (hours < 1) return `${Math.max(Math.floor(ms / 60_000), 1)} นาที`;
  if (hours < 24) return `${hours} ชม.`;
  return `${Math.floor(hours / 24)} วัน`;
}

/** "2 ชม. 30 นาที" — working time is never rolled into days: a day depends on the calendar. */
function workGap(ms: number): string {
  const hours = Math.floor(ms / 3_600_000);
  const minutes = Math.floor((ms % 3_600_000) / 60_000);
  if (hours < 1) return `${Math.max(minutes, 1)} นาที`;
  return minutes ? `${hours} ชม. ${minutes} นาที` : `${hours} ชม.`;
}

/** A budget in whole working days when it divides by the 8-hour day the types are set in. */
function budgetText(ms: number): string {
  const hours = ms / 3_600_000;
  return Number.isInteger(hours) && hours % 8 === 0 ? `${hours / 8} วัน` : workGap(ms);
}

/**
 * The `ครบกำหนด` badge (§16 หน้าที่ 2 column, หน้าที่ 4 header).
 *
 * A stopped clock shows the budget it still owes (frozen, not counting down),
 * never a deadline — the time is not running. A running one shows past due or
 * counting down; a finished one its fixed verdict.
 *
 * `now` is passed in rather than read here: reading the clock during render
 * makes the same row render differently on an incidental re-render, so the
 * page takes one reading and every row is measured against it.
 *
 * Its own module, and free of hooks, so the server-rendered detail page can
 * import it without pulling in the list's table, tabs and filters. Two screens
 * showing the same deadline had to compute it the same way: a second copy is
 * how a row and the page it links to start disagreeing, which is precisely
 * what SCOPE-02 forbids.
 */
export function DueCell({ row, now }: { row: Deadline; now: number }) {
  const verdict = dueVerdict(row, now);

  switch (verdict.kind) {
    case "paused":
      return <Tag>{messages.myWork.clockPaused}</Tag>;
    case "waiting":
      return <Tag>{messages.myWork.waitingBudget(budgetText(verdict.budgetMs))}</Tag>;
    case "paused_left":
      return <Tag color="green">{messages.myWork.pausedLeft(workGap(verdict.leftMs))}</Tag>;
    case "paused_over":
      return <Tag color="red">{messages.myWork.pausedOver(workGap(verdict.overMs))}</Tag>;
    case "on_time":
      return <Tag color="green">{messages.myWork.onTime}</Tag>;
    case "late":
      return (
        <Tag color="red">
          {verdict.workMs === null
            ? messages.myWork.late
            : messages.myWork.lateByWork(workGap(verdict.workMs))}
        </Tag>
      );
    case "late_workdays":
      return <Tag color="red">{messages.myWork.lateByWorkdays(verdict.days)}</Tag>;
    case "overdue":
      return <Tag color="red">{messages.myWork.overdueBy(humanGap(verdict.byMs))}</Tag>;
    case "due_in":
      return <Tag color="green">{messages.myWork.dueIn(humanGap(verdict.inMs))}</Tag>;
    case "none":
      return <Text type="secondary">—</Text>;
    default: {
      const exhaustive: never = verdict;
      return exhaustive;
    }
  }
}

/**
 * The same badge, timing itself — for the single-badge case.
 *
 * The list hands every row one reading so a table cannot disagree with itself;
 * a detail page shows exactly one deadline, so there is nothing to keep in
 * step and no reason to make a server component read the clock. `useState`
 * with a lazy initialiser, like both list screens, so the reading happens once
 * on mount rather than on every render.
 */
export function DueBadge({ row }: { row: Deadline }) {
  const [now] = useState(() => Date.now());

  return <DueCell row={row} now={now} />;
}
