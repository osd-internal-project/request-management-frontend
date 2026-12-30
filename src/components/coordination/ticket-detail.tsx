"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Alert, Button, Card, ConfigProvider, Form, Grid } from "antd";
import Text from "antd/es/typography/Text";
import type { CoordinationOptions } from "@/lib/api/call-logs/types";
import type {
  TicketAction,
  TicketAssignees,
  TicketDetail,
  TicketEvent,
} from "@/lib/api/tickets/types";
import { messages } from "@/lib/messages";
import { ROUTES } from "@/lib/routes";
import { uploadTicketFiles, writeTicket } from "./api";
import { allowance, when, workingTime } from "./format";
import { PHONE_THEME } from "./list-parts";
import {
  AssetFact,
  changeLine,
  CommentsCard,
  ContractFact,
  Fact,
  FactGrid,
  Facts,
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
import { SlaBadge, TicketStatusTag } from "./sla-badge";
import { TicketDialog, type TicketDialogAction } from "./ticket-dialogs";
import { ReportCard, type ReportValues } from "./ticket-report";

const m = messages.tickets;
const d = m.detail;
const c = messages.callLogs;

/** The one next move of each status comes first and filled; the rest follow in this order. */
const PRIMARY: readonly TicketAction[] = [
  "receive",
  "finish",
  "resume",
  "resubmit",
  "complete",
];
const SECONDARY: readonly TicketAction[] = [
  "hold",
  "reopen",
  "assign",
  "return",
  "cancel",
];

/** One Ticket: the work, how it went, who is in it, and the moves this person has now. */
export function TicketDetailView({
  initial,
  readAt,
  options,
  assignees,
  companyName,
  canOpenCustomer,
  canOpenContract,
}: {
  readonly initial: TicketDetail;
  /** When the server read it; the time badge is measured against this. */
  readonly readAt: string;
  readonly options: CoordinationOptions;
  readonly assignees: TicketAssignees;
  readonly companyName: string;
  readonly canOpenCustomer: boolean;
  readonly canOpenContract: boolean;
}) {
  const router = useRouter();
  const isPhone = Grid.useBreakpoint().md === false;
  const { record: ticket, keep: show } = useRecord(initial);
  const now = Date.parse(readAt);
  const [dialog, setDialog] = useState<TicketDialogAction | null>(null);
  const [busy, setBusy] = useState<TicketAction | null>(null);
  const [report] = Form.useForm<ReportValues>();

  function keep(next: TicketDetail) {
    show(next);
    // The system may have picked it; the rest of what is typed stays.
    if (
      ticket.actions.includes("report") &&
      next.subStatus?.id !== ticket.subStatus?.id
    )
      report.setFieldValue("sub_status_id", next.subStatus?.id);
  }
  const save = useRecordWrite(keep);

  async function start(action: TicketAction) {
    if (action === "receive" || action === "resume") {
      setBusy(action);
      await save(
        writeTicket(`/${ticket.id}/${action}`, "POST", {}),
        m.done[action],
      );
      setBusy(null);
      return;
    }
    if (action === "finish") {
      const hours = report.getFieldValue("work_hours") as number | null;
      if (!hours || hours <= 0) {
        report.setFields([
          { name: "work_hours", errors: [m.report.requireHours] },
        ]);
        report.scrollToField("work_hours", { focus: true, block: "center" });
        return;
      }
    }
    setDialog(action as TicketDialogAction);
  }

  const { actions, sla, returned } = ticket;
  // While it waits for its opener, editing is the point; otherwise it is a link on the card.
  const editFirst = ticket.status === "returned" && actions.includes("edit");
  const buttons = [
    ...PRIMARY.filter((action) => actions.includes(action)),
    ...(editFirst ? (["edit"] as const) : []),
    ...SECONDARY.filter((action) => actions.includes(action)),
  ];

  return (
    <ConfigProvider theme={isPhone ? PHONE_THEME : undefined}>
      <div
        className={`flex flex-col gap-4 ${buttons.length ? "max-md:pb-32" : ""}`}
      >
        <RecordHeader
          title={`${ticket.ticketNo} · ${ticket.subject}`}
          tags={
            <>
              <TicketStatusTag status={ticket.status} />
              {ticket.status !== "cancelled" && sla && (
                <SlaBadge sla={sla} status={ticket.status} now={now} />
              )}
              {ticket.subStatus && (
                <Text type="secondary">{ticket.subStatus.name}</Text>
              )}
            </>
          }
          actions={buttons.map((action) => (
            <Button
              key={action}
              type={PRIMARY.includes(action) ? "primary" : "default"}
              danger={action === "cancel"}
              loading={busy === action}
              onClick={() => void start(action)}
            >
              {m.actions[action]}
            </Button>
          ))}
        />
        {returned && (
          <Alert
            type="warning"
            title={d.returnedBy(returned.by ?? c.none)}
            description={returned.reason}
          />
        )}

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
          {/* Phones read: who to call, the work, how it went, comments, then the rest. */}
          <div className="flex min-w-0 flex-col gap-4 max-lg:contents">
            <div className="max-lg:order-2">
              <JobCard
                ticket={ticket}
                companyName={companyName}
                canOpenContract={canOpenContract}
                onEdit={
                  actions.includes("edit") && !editFirst
                    ? () => setDialog("edit")
                    : undefined
                }
                save={save}
              />
            </div>
            <div className="max-lg:order-3">
              <ReportCard
                ticket={ticket}
                options={options}
                form={report}
                save={save}
                onChange={keep}
              />
            </div>
            <div className="max-lg:order-4">
              <CommentsCard
                comments={ticket.comments}
                canComment={ticket.canComment}
                closedText={
                  ticket.status === "cancelled" ? d.cancelled : d.closed
                }
                onSend={(body) =>
                  save(writeTicket(`/${ticket.id}/comments`, "POST", { body }))
                }
              />
            </div>
          </div>
          <div className="flex min-w-0 flex-col gap-4 max-lg:contents">
            <div className="max-lg:order-1">
              <PeopleCard
                record={ticket}
                callerLabel={m.fields.requester}
                onsiteContact={ticket.onsiteContact}
                canOpenCustomer={canOpenCustomer}
              />
            </div>
            <div className="max-lg:order-5">
              <PartiesCard ticket={ticket} />
            </div>
            <div className="max-lg:order-6">
              <TimelineCard items={timelineOf(ticket.events)} />
            </div>
          </div>
        </div>
      </div>

      {dialog && (
        <TicketDialog
          action={dialog}
          ticket={ticket}
          options={options}
          assignees={assignees}
          report={() => report.getFieldsValue(true) as ReportValues}
          canSearchCustomers={canOpenCustomer}
          onClose={() => setDialog(null)}
          onSaved={(next) => {
            setDialog(null);
            if (next) keep(next);
            else {
              router.push(ROUTES.tickets);
              router.refresh();
            }
          }}
        />
      )}
    </ConfigProvider>
  );
}

/** The due date in words: a stopped clock has none to give. */
function dueText({ sla, status }: TicketDetail): string | null {
  if (["finished", "completed", "cancelled"].includes(status)) return null;
  if (!sla) return m.due.noneHint;
  if (status === "on_hold") return m.due.whenResumed;
  if (status === "returned") return m.due.whenResubmitted;
  return when(sla.dueAt);
}

function JobCard({
  ticket,
  companyName,
  canOpenContract,
  onEdit,
  save,
}: {
  readonly ticket: TicketDetail;
  readonly companyName: string;
  readonly canOpenContract: boolean;
  readonly onEdit?: () => void;
  readonly save: ReturnType<typeof useRecordWrite<TicketDetail>>;
}) {
  const { sla, callLog, refTicket } = ticket;
  const due = dueText(ticket);
  return (
    <Card
      title={d.job}
      size="small"
      extra={
        onEdit && (
          <Button type="link" onClick={onEdit}>
            {c.detail.edit}
          </Button>
        )
      }
    >
      <div className="flex flex-col gap-4">
        <p className="m-0 break-words whitespace-pre-wrap">
          {ticket.detail ?? <Text type="secondary">{c.detail.noDetail}</Text>}
        </p>
        <FileSection
          files={ticket.requestFiles}
          base={`tickets/${ticket.id}`}
          onRemove={(fileId) =>
            save(
              writeTicket(`/${ticket.id}/attachments/${fileId}`, "DELETE"),
              c.files.removed,
            )
          }
          onAttach={
            ticket.actions.includes("attach")
              ? (files) =>
                  save(
                    uploadTicketFiles(ticket.id, files, "request"),
                    c.files.attached,
                  )
              : undefined
          }
        />
        <FactGrid>
          <GridFact label={m.fields.requestType}>{ticket.requestType}</GridFact>
          <GridFact label={m.fields.jobType}>{ticket.jobType.name}</GridFact>
          <GridFact label={m.fields.priority}>
            {[ticket.priority.name, sla && allowance(sla.hours, sla.coverage)]
              .filter(Boolean)
              .join(" ")}
          </GridFact>
          <GridFact label={c.fields.workType}>{ticket.workType.name}</GridFact>
          {ticket.symptom && (
            <GridFact
              label={
                ticket.requestType === "Incident"
                  ? m.fields.symptom
                  : m.fields.subJob
              }
            >
              {ticket.symptom.name}
            </GridFact>
          )}
          {due && <GridFact label={m.fields.dueAt}>{due}</GridFact>}
          <GridFact label={m.fields.requestedAt}>
            {when(ticket.requestedAt)}
          </GridFact>
          <GridFact label={m.fields.appointmentAt}>
            {ticket.appointmentAt
              ? when(ticket.appointmentAt)
              : d.noAppointment}
          </GridFact>
          {ticket.channel && (
            <GridFact label={c.fields.channel}>{ticket.channel.name}</GridFact>
          )}
          {callLog && (
            <GridFact label={m.fields.callLog}>
              <LinkOrText
                href={callLog.id && ROUTES.callLogDetail(callLog.id)}
                text={callLog.callLogNo}
              />
            </GridFact>
          )}
          {refTicket && (
            <GridFact label={m.fields.refTicket}>
              <LinkOrText
                href={refTicket.id && ROUTES.ticketDetail(refTicket.id)}
                text={refTicket.ticketNo}
              />
            </GridFact>
          )}
          <ContractFact record={ticket} canOpen={canOpenContract} />
          <AssetFact record={ticket} />
          <GridFact label={c.fields.company}>{companyName}</GridFact>
        </FactGrid>
        {ticket.cancelReason && (
          <p className="m-0">{c.detail.cancelReason(ticket.cancelReason)}</p>
        )}
        <Text type="secondary" className="text-xs">
          {m.form.later}
        </Text>
      </div>
    </Card>
  );
}

function LinkOrText({
  href,
  text,
}: {
  readonly href: string | null;
  readonly text: string;
}) {
  return href ? (
    <Link href={href} className={TAP}>
      {text}
    </Link>
  ) : (
    text
  );
}

function PartiesCard({ ticket }: { readonly ticket: TicketDetail }) {
  return (
    <Card title={d.parties} size="small">
      <Facts>
        <Fact label={m.fields.opener}>
          <Staff person={ticket.opener} />
        </Fact>
        <Fact label={m.fields.assignee}>
          {ticket.assignee ? <Staff person={ticket.assignee} /> : d.noAssignee}
        </Fact>
        <Fact label={m.fields.team}>{ticket.team?.name ?? c.none}</Fact>
        {ticket.receivedAt && (
          <Fact label={m.fields.receivedAt}>{when(ticket.receivedAt)}</Fact>
        )}
        {ticket.finishedAt && (
          <Fact label={m.fields.finishedAt}>{when(ticket.finishedAt)}</Fact>
        )}
      </Facts>
    </Card>
  );
}

const BAD = ["held", "returned", "reopened", "cancelled", "file_removed"];
const GOOD = ["finished", "completed"];

function titleOf({ type, data }: TicketEvent): string {
  if (type === "created" && data?.to)
    return data.callLogNo ? m.openedFromCallLog(data.to) : m.opened(data.to);
  if (type === "assigned" && data?.to) return m.assigned(data.to);
  const job = data?.changes?.find((change) => change.field === "job_type");
  if (type === "updated" && job)
    return m.jobChanged(job.from ?? c.none, job.to ?? c.none);
  return m.events[type] ?? type;
}

function previousLine(previous: NonNullable<TicketEvent["data"]>["previous"]) {
  if (!previous?.name) return undefined;
  const { name, receivedAt, finishedAt, workHours } = previous;
  return [
    finishedAt
      ? m.previousFinished(name, when(finishedAt))
      : receivedAt && m.previousReceived(name, when(receivedAt)),
    workHours !== undefined && m.previousHours(workHours),
  ]
    .filter(Boolean)
    .join(" ");
}

/** Reminders that repeat between two things people did read as one line. */
function timelineOf(events: readonly TicketEvent[]): TimelineItem[] {
  const items: TimelineItem[] = [];
  let sent = new Map<string, { index: number; times: number }>();
  for (const event of events) {
    const code = event.type === "reminded" ? event.data?.code : undefined;
    if (!code) {
      sent = new Map();
      items.push(timelineItem(event));
      continue;
    }
    const { index, times } = sent.get(code) ?? {
      index: items.length,
      times: 0,
    };
    sent.set(code, { index, times: times + 1 });
    if (!times) items.push(reminderItem(event, code));
    else
      items[index] = {
        ...items[index],
        lines: [
          items[index].lines[0],
          m.remindedAgain(times + 1, when(event.createdAt)),
        ],
      };
  }
  return items;
}

function reminderItem(event: TicketEvent, code: string): TimelineItem {
  const { percent, names = [], more = 0 } = event.data ?? {};
  return {
    id: event.id,
    title: m.reminded[code]?.(percent) ?? m.remindedOther,
    actor: event.actor,
    createdAt: event.createdAt,
    tone: "bad",
    lines: [m.remindedTo(names, more)],
  };
}

function timelineItem(event: TicketEvent): TimelineItem {
  const { data, fromStatus, toStatus } = event;
  return {
    id: event.id,
    title: titleOf(event),
    actor: event.actor,
    createdAt: event.createdAt,
    move:
      fromStatus && toStatus && fromStatus !== toStatus
        ? m.move(m.status[fromStatus], m.status[toStatus])
        : undefined,
    tone: BAD.includes(event.type)
      ? "bad"
      : GOOD.includes(event.type)
        ? "good"
        : "neutral",
    lines: [
      data?.subStatus,
      data?.name &&
        [data.name, data.minutes && workingTime(data.minutes * 60_000)]
          .filter(Boolean)
          .join(" · "),
      data?.reason,
      data?.note,
      previousLine(data?.previous),
      ...(data?.names ?? []),
      ...(data?.changes ?? [])
        .filter((change) => change.field !== "job_type")
        .map((change) => changeLine(change, m.changeFields)),
    ].filter((line): line is string => Boolean(line)),
  };
}
