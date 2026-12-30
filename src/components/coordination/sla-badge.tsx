"use client";

import { Tag } from "antd";
import Text from "antd/es/typography/Text";
import { humanGap } from "@/components/requests/due-badge";
import type { TicketSla, TicketStatus } from "@/lib/api/tickets/types";
import { messages } from "@/lib/messages";
import { workingTime } from "./format";

const s = messages.tickets.sla;

export interface Verdict {
  text: string;
  color?: "green" | "orange" | "red";
}

/** One line on where the clock stands. `null` = nothing to say: no time set, or cancelled. */
export function slaVerdict(
  sla: TicketSla | null,
  status: TicketStatus,
  now: number,
): Verdict | null {
  if (!sla || status === "cancelled") return null;
  if (sla.waiting) return { text: s.waiting };
  const color = sla.late ? "red" : sla.near ? "orange" : "green";
  if (sla.state === "stopped")
    return sla.late
      ? { text: s.finishedLate(workingTime(-sla.leftMs)), color }
      : { text: s.onTime, color };
  if (sla.state === "paused") {
    const time = workingTime(Math.abs(sla.leftMs));
    return { text: sla.late ? s.pausedLate(time) : s.pausedLeft(time), color };
  }
  const gap = Date.parse(sla.dueAt) - now;
  return gap < 0
    ? { text: s.late(humanGap(-gap)), color: "red" }
    : { text: s.left(humanGap(gap)), color };
}

export function SlaBadge({
  sla,
  status,
  now,
}: {
  readonly sla: TicketSla | null;
  readonly status: TicketStatus;
  /** One reading for the whole page, so its rows agree with each other. */
  readonly now: number;
}) {
  const verdict = slaVerdict(sla, status, now);
  return verdict ? (
    <Tag color={verdict.color} className="me-0!">
      {verdict.text}
    </Tag>
  ) : (
    <Text type="secondary">{messages.callLogs.none}</Text>
  );
}

export function TicketStatusTag({ status }: { readonly status: TicketStatus }) {
  return (
    <Tag color={messages.tickets.statusColor[status]} className="me-0!">
      {messages.tickets.status[status]}
    </Tag>
  );
}
