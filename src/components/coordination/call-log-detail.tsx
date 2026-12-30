"use client";

import { useState } from "react";
import Link from "next/link";
import { Button, Card, ConfigProvider, Grid, Tag } from "antd";
import Text from "antd/es/typography/Text";
import type {
  CallLogDetail,
  CallLogEvent,
  CoordinationOptions,
  LinkedTicket,
} from "@/lib/api/call-logs/types";
import type { TicketAssignees } from "@/lib/api/tickets/types";
import { messages } from "@/lib/messages";
import { ROUTES } from "@/lib/routes";
import { uploadCallLogFiles, writeCallLog } from "./api";
import { CallLogDialog, type CallLogAction } from "./call-log-dialogs";
import { when } from "./format";
import { PHONE_THEME } from "./list-parts";
import {
  AssetFact,
  changeLine,
  CommentsCard,
  ContractFact,
  FactGrid,
  FileSection,
  GridFact,
  PeopleCard,
  RecordHeader,
  Staff,
  TAP,
  TimelineCard,
  useRecord,
  useRecordWrite,
  type TimelineItem,
} from "./record-parts";
import { TicketStatusTag } from "./sla-badge";
import { ReportView } from "./ticket-report-view";

const m = messages.callLogs;
const d = m.detail;
const a = m.actions;

interface ActionButton {
  action: CallLogAction;
  label: string;
  primary?: boolean;
  danger?: boolean;
}

function actionsOf(
  callLog: CallLogDetail,
  canOpenTicket: boolean,
): ActionButton[] {
  if (!callLog.canManage) return [];
  const followUp = {
    action: "followUp",
    label: callLog.followUpAt ? a.moveFollowUp : a.setFollowUp,
  } as const;
  if (callLog.status === "new")
    return [
      { action: "close", label: a.close, primary: true },
      ...(canOpenTicket
        ? [{ action: "openTicket", label: a.openTicket } as const]
        : []),
      followUp,
      { action: "cancel", label: a.cancel, danger: true },
    ];
  return callLog.followUpAt
    ? [{ action: "followedUp", label: a.followedUp, primary: true }, followUp]
    : [followUp];
}

/** One Call log: what it was about, who called, how it ended, and what happened since. */
export function CallLogDetailView({
  initial,
  options,
  assignees,
  companyName,
  canOpenCustomer,
  canOpenContract,
}: {
  readonly initial: CallLogDetail;
  readonly options: CoordinationOptions;
  /** `null` = this person may not open a Ticket. */
  readonly assignees: TicketAssignees | null;
  readonly companyName: string;
  readonly canOpenCustomer: boolean;
  readonly canOpenContract: boolean;
}) {
  const isPhone = Grid.useBreakpoint().md === false;
  const { record: callLog, keep } = useRecord(initial);
  const [action, setAction] = useState<CallLogAction | null>(null);
  const save = useRecordWrite(keep);
  const buttons = actionsOf(callLog, assignees !== null);
  const { ticket } = callLog;

  return (
    <ConfigProvider theme={isPhone ? PHONE_THEME : undefined}>
      <div
        className={`flex flex-col gap-4 ${buttons.length ? "max-md:pb-32" : ""}`}
      >
        <RecordHeader
          title={`${callLog.callLogNo} · ${callLog.subject}`}
          tags={
            <>
              <Tag color={m.statusColor[callLog.status]} className="me-0!">
                {m.status[callLog.status]}
              </Tag>
              {callLog.followUpAt && (
                <Text type="secondary">
                  {m.followUpOn(when(callLog.followUpAt))}
                </Text>
              )}
            </>
          }
          actions={buttons.map((button) => (
            <Button
              key={button.action}
              type={button.primary ? "primary" : "default"}
              danger={button.danger}
              onClick={() => setAction(button.action)}
            >
              {button.label}
            </Button>
          ))}
        />

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="flex min-w-0 flex-col gap-4">
            <Card
              title={d.subject}
              size="small"
              extra={
                callLog.canManage && (
                  <Button type="link" onClick={() => setAction("edit")}>
                    {d.edit}
                  </Button>
                )
              }
            >
              <div className="flex flex-col gap-4">
                <p className="m-0 break-words whitespace-pre-wrap">
                  {callLog.detail ?? <Text type="secondary">{d.noDetail}</Text>}
                </p>
                <FileSection
                  files={callLog.files}
                  base={`call-logs/${callLog.id}`}
                  onRemove={(fileId) =>
                    save(
                      writeCallLog(
                        `/${callLog.id}/attachments/${fileId}`,
                        "DELETE",
                      ),
                      m.files.removed,
                    )
                  }
                  onAttach={
                    callLog.canManage
                      ? (files) =>
                          save(
                            uploadCallLogFiles(callLog.id, files),
                            m.files.attached,
                          )
                      : undefined
                  }
                />
                <SubjectFacts
                  callLog={callLog}
                  companyName={companyName}
                  canOpenContract={canOpenContract}
                />
              </div>
            </Card>
            <Card title={d.result} size="small">
              <Result callLog={callLog} />
            </Card>
            <CommentsCard
              comments={callLog.comments}
              canComment={callLog.canComment}
              closedText={d.cannotComment}
              onSend={(body) =>
                save(writeCallLog(`/${callLog.id}/comments`, "POST", { body }))
              }
            />
          </div>
          <div className="flex min-w-0 flex-col gap-4">
            {ticket && <TicketCard ticket={ticket} />}
            <PeopleCard
              record={callLog}
              callerLabel={m.fields.caller}
              canOpenCustomer={canOpenCustomer}
            />
            <TimelineCard items={callLog.events.map(timelineItem)} />
          </div>
        </div>
      </div>

      {action && (
        <CallLogDialog
          action={action}
          callLog={callLog}
          options={options}
          assignees={assignees}
          canSearchCustomers={canOpenCustomer}
          onClose={() => setAction(null)}
          onSaved={(next) => {
            keep(next);
            setAction(null);
          }}
        />
      )}
    </ConfigProvider>
  );
}

function SubjectFacts({
  callLog,
  companyName,
  canOpenContract,
}: {
  readonly callLog: CallLogDetail;
  readonly companyName: string;
  readonly canOpenContract: boolean;
}) {
  return (
    <FactGrid>
      <GridFact label={m.fields.type}>{callLog.type.name}</GridFact>
      {callLog.channel && (
        <GridFact label={m.fields.channel}>{callLog.channel.name}</GridFact>
      )}
      <GridFact label={m.fields.contactedAt}>
        {when(callLog.contactedAt)}
      </GridFact>
      <GridFact label={m.fields.owner}>
        <Staff person={callLog.owner} />
      </GridFact>
      {callLog.workType && (
        <GridFact label={m.fields.workType}>{callLog.workType.name}</GridFact>
      )}
      {callLog.appointmentAt && (
        <GridFact label={m.fields.appointmentAt}>
          {when(callLog.appointmentAt)}
        </GridFact>
      )}
      <ContractFact record={callLog} canOpen={canOpenContract} />
      <AssetFact record={callLog} />
      <GridFact label={m.fields.company}>{companyName}</GridFact>
    </FactGrid>
  );
}

/** How it ended: this record's own words, or the Ticket's once it was handed on. */
function Result({ callLog }: { readonly callLog: CallLogDetail }) {
  const { ticket } = callLog;
  if (callLog.status === "cancelled")
    return d.cancelReason(callLog.cancelReason ?? m.none);
  if (ticket) {
    const done = ticket.status === "finished" || ticket.status === "completed";
    return (
      <div className="flex flex-col gap-3">
        <Text type="secondary">
          {d.ticketResult} <TicketLink ticket={ticket} />
        </Text>
        {done && ticket.id !== null ? (
          <ReportView
            base={`tickets/${ticket.id}`}
            report={ticket.report}
            resultFiles={ticket.files.filter((f) => f.purpose === "result")}
            closingFiles={ticket.files.filter((f) => f.purpose === "closing")}
          />
        ) : (
          !done &&
          (ticket.status === "cancelled"
            ? d.ticketCancelled
            : d.ticketPending(messages.tickets.status[ticket.status]))
        )}
      </div>
    );
  }
  return callLog.result ? (
    <p className="m-0 break-words whitespace-pre-wrap">{callLog.result}</p>
  ) : (
    <Text type="secondary">
      {callLog.type.requiresResult ? d.noResult : d.resultNotNeeded}
    </Text>
  );
}

function TicketLink({ ticket }: { readonly ticket: LinkedTicket }) {
  return ticket.id ? (
    <Link href={ROUTES.ticketDetail(ticket.id)} className={TAP}>
      {ticket.ticketNo}
    </Link>
  ) : (
    ticket.ticketNo
  );
}

function TicketCard({ ticket }: { readonly ticket: LinkedTicket }) {
  return (
    <Card title={messages.tickets.title} size="small">
      <div className="flex items-center justify-between gap-2">
        <TicketLink ticket={ticket} />
        <TicketStatusTag status={ticket.status} />
      </div>
      <Text type="secondary">
        {ticket.id === null
          ? m.hiddenRef
          : [
              ticket.assigneeName ?? messages.tickets.waitingTeam,
              ticket.teamName,
            ]
              .filter(Boolean)
              .join(" · ")}
      </Text>
    </Card>
  );
}

const BAD = ["cancelled", "file_removed"];
const GOOD = ["closed", "ticket_opened", "followed_up"];

function timelineItem(event: CallLogEvent): TimelineItem {
  const { data } = event;
  const title = m.events[event.type] ?? event.type;
  return {
    id: event.id,
    actor: event.actor,
    createdAt: event.createdAt,
    title: data?.ticketNo
      ? m.ticketOpened(data.ticketNo)
      : data?.at
        ? `${title} ${when(data.at)}`
        : title,
    tone: BAD.includes(event.type)
      ? "bad"
      : GOOD.includes(event.type)
        ? "good"
        : "neutral",
    lines: [
      data?.reason,
      data?.result ?? undefined,
      data?.note,
      ...(data?.names ?? []),
      ...(data?.changes ?? []).map((change) => changeLine(change)),
    ].filter((line): line is string => Boolean(line)),
  };
}
