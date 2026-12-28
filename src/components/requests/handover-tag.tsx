import { Tag } from "antd";
import { messages } from "@/lib/messages";

/**
 * "รอ … กดรับ" beside a status that has not changed: the work was handed on
 * mid-way and its new holder has not accepted it (28 ธ.ค. 2569).
 */
export function HandoverTag({
  row,
}: {
  readonly row: {
    handoverAt?: string | null;
    assignee?: { displayName: string } | null;
  };
}) {
  if (!row.handoverAt || !row.assignee) return null;
  return (
    <Tag color="gold">
      {messages.myWork.awaitingAcceptance(row.assignee.displayName)}
    </Tag>
  );
}
