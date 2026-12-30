"use client";

import type { ComponentProps, ReactNode } from "react";
import { Tag } from "antd";
import Text from "antd/es/typography/Text";
import type { TicketReport } from "@/lib/api/tickets/types";
import { messages } from "@/lib/messages";
import { FileList } from "./record-parts";

const m = messages.tickets;
const r = m.report;
type Files = ComponentProps<typeof FileList>["files"];

/** What the work came to, read only: on the Ticket and on the Call log it came from. */
export function ReportView({
  base,
  report,
  resultFiles,
  closingFiles,
  onRemove,
}: {
  readonly base: string;
  readonly report: TicketReport;
  readonly resultFiles: Files;
  readonly closingFiles: Files;
  /** On the Ticket itself: whoever attached a file may still take it off. */
  readonly onRemove?: (fileId: string) => Promise<boolean>;
}) {
  const rows: [string, ReactNode][] = [];
  const text = (
    label: string,
    tag: string | undefined,
    body: string | null,
  ) => {
    if (!tag && !body) return;
    rows.push([
      label,
      <>
        {tag && <Tag className="mb-1 whitespace-normal!">{tag}</Tag>}
        {body && <p className="m-0 break-words whitespace-pre-wrap">{body}</p>}
      </>,
    ]);
  };
  text(r.problem, report.cause?.name, report.problem);
  text(r.solution, report.solutionType?.name, report.solution);
  text(r.result, undefined, report.result);
  if (resultFiles.length)
    rows.push([
      r.files,
      <FileList key="r" files={resultFiles} base={base} onRemove={onRemove} />,
    ]);
  if (report.workHours !== null)
    rows.push([r.workHours, messages.callLogs.hours(report.workHours)]);
  text(r.summary, undefined, report.summary);
  if (closingFiles.length)
    rows.push([
      r.closingFiles,
      <FileList key="c" files={closingFiles} base={base} />,
    ]);

  if (!rows.length) return <Text type="secondary">{m.detail.noReport}</Text>;
  return (
    <dl className="m-0 flex flex-col gap-3">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt className="text-xs text-[var(--app-text-secondary)]">{label}</dt>
          <dd className="m-0">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
