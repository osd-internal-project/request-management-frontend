import { Tag } from "antd";
import type { CallLogListItem } from "@/lib/api/call-logs/types";
import { messages } from "@/lib/messages";

const m = messages.callLogs;

export function CallLogStatusTag({
  status,
}: {
  readonly status: CallLogListItem["status"];
}) {
  return (
    <Tag color={m.statusColor[status]} className="me-0!">
      {m.status[status]}
    </Tag>
  );
}
