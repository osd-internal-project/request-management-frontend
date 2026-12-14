"use client";

import Link from "next/link";
import { Alert, Card } from "antd";
import type { LeadWeeklySummary } from "@/lib/api/reports";
import { messages } from "@/lib/messages";
import { ROUTES } from "@/lib/routes";
import { count } from "./format";
import { ActivityTable, Figure } from "./shared";

const m = messages.leadDashboards;
const w = m.weeklySummary;
const MEETING_TYPES = ["meeting", "visit"];

/**
 * นัดหมายในช่วงที่เลือก (ทุกชนิดกิจกรรม) ที่กำลังจะถึง ใกล้สุดก่อน กับการเข้าพบที่ทำแล้ว.
 * นัดที่เลยวันแล้วยังไม่ปิดไม่อยู่ในสองกลุ่มนี้ — บอกจำนวนและชี้ไปหน้า Follow-up.
 */
export function WeeklySummaryView({
  data,
  canFollowUp,
}: {
  data: LeadWeeklySummary;
  canFollowUp: boolean;
}) {
  const meetings = data.activity_tracker.filter((row) =>
    MEETING_TYPES.includes(row.type),
  );
  // ที่กำลังจะถึง = ทุกชนิดกิจกรรมที่นัดไว้และยังไม่ทำ ไม่เฉพาะการเข้าพบ
  const upcoming = data.activity_tracker
    .filter((row) => row.status === "pending")
    .slice()
    .reverse();
  const visited = meetings.filter((row) => row.status === "completed");
  const overdue = data.activity_tracker.filter(
    (row) => row.status === "overdue",
  ).length;
  const customers = (rows: typeof meetings) =>
    new Set(rows.map((row) => row.lead_id)).size;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Figure
          label={w.upcoming}
          value={count(upcoming.length)}
          hint={w.customers(customers(upcoming))}
          note={w.upcomingHint}
        />
        <Figure
          label={w.visited}
          value={count(visited.length)}
          hint={w.customers(customers(visited))}
        />
      </div>

      {overdue > 0 && (
        <Alert type="warning" showIcon title={w.overdue(overdue)} />
      )}

      <Card size="small" title={`${w.upcoming} · ${count(upcoming.length)}`}>
        <ActivityTable
          rows={upcoming}
          statuses={data.statuses}
          empty={w.emptyUpcoming}
        />
      </Card>
      <Card size="small" title={`${w.visited} · ${count(visited.length)}`}>
        <ActivityTable
          rows={visited}
          statuses={data.statuses}
          empty={m.visits.emptyRecent}
        />
      </Card>

      {canFollowUp && (
        <Link href={ROUTES.leadFollowUp} className="text-sm">
          {m.openFollowUp} →
        </Link>
      )}
    </div>
  );
}
