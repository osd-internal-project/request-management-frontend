"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import {
  App,
  Button,
  Card,
  ConfigProvider,
  Form,
  Grid,
  Input,
  Tag,
} from "antd";
import Text from "antd/es/typography/Text";
import Title from "antd/es/typography/Title";
import { FileLabel, FileNo } from "@/components/ui/file-no";
import type {
  CallLogDetail,
  CallLogEvent,
  CallLogFile,
  CallLogFormOptions,
  PersonDetails,
} from "@/lib/api/call-logs/types";
import { messages } from "@/lib/messages";
import { ROUTES } from "@/lib/routes";
import { uploadCallLogFiles, writeCallLog } from "./api";
import { AttachButton, FileChip } from "./attachments";
import { CallLogDialog, type CallLogAction } from "./call-log-dialogs";
import {
  assetLine,
  branchOf,
  contractLine,
  locationUse,
  mapUrl,
  when,
} from "./format";

/** A link in running text, tall enough for a finger on a phone. */
const TAP = "inline-flex min-h-11 items-center md:min-h-0";

const m = messages.callLogs;
const d = m.detail;
const a = m.actions;

interface ActionButton {
  action: CallLogAction;
  label: string;
  primary?: boolean;
  danger?: boolean;
}

function actionsOf(callLog: CallLogDetail): ActionButton[] {
  if (!callLog.canManage) return [];
  const followUp = {
    action: "followUp",
    label: callLog.followUpAt ? a.moveFollowUp : a.setFollowUp,
  } as const;
  if (callLog.status === "new")
    return [
      { action: "close", label: a.close, primary: true },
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
  companyName,
  canOpenCustomer,
  canOpenContract,
}: {
  readonly initial: CallLogDetail;
  readonly options: CallLogFormOptions;
  readonly companyName: string;
  readonly canOpenCustomer: boolean;
  readonly canOpenContract: boolean;
}) {
  const isPhone = Grid.useBreakpoint().md === false;
  const [callLog, setCallLog] = useState(initial);
  const [action, setAction] = useState<CallLogAction | null>(null);
  const cancelled = callLog.status === "cancelled";

  return (
    <ConfigProvider
      theme={isPhone ? { token: { controlHeight: 44 } } : undefined}
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <Title level={4} className="mb-1! break-words">
              {callLog.callLogNo} · {callLog.subject}
            </Title>
            <span className="flex flex-wrap items-center gap-2">
              <Tag color={m.statusColor[callLog.status]} className="me-0!">
                {m.status[callLog.status]}
              </Tag>
              {callLog.followUpAt && (
                <Text type="secondary">
                  {m.followUpOn(when(callLog.followUpAt))}
                </Text>
              )}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {actionsOf(callLog).map((button) => (
              <Button
                key={button.action}
                type={button.primary ? "primary" : "default"}
                danger={button.danger}
                onClick={() => setAction(button.action)}
              >
                {button.label}
              </Button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="flex min-w-0 flex-col gap-4">
            <SubjectCard
              callLog={callLog}
              companyName={companyName}
              canOpenContract={canOpenContract}
              onEdit={() => setAction("edit")}
              onChange={setCallLog}
            />
            <Card title={d.result} size="small">
              {cancelled ? (
                d.cancelReason(callLog.cancelReason ?? m.none)
              ) : callLog.result ? (
                <p className="m-0 break-words whitespace-pre-wrap">
                  {callLog.result}
                </p>
              ) : (
                <Text type="secondary">
                  {callLog.type.requiresResult ? d.noResult : d.resultNotNeeded}
                </Text>
              )}
            </Card>
            <CommentsCard callLog={callLog} onChange={setCallLog} />
          </div>
          <div className="flex min-w-0 flex-col gap-4">
            <PeopleCard callLog={callLog} canOpenCustomer={canOpenCustomer} />
            <Card title={d.timeline} size="small">
              <ol className="m-0 flex list-none flex-col p-0">
                {callLog.events.map((event) => (
                  <TimelineRow key={event.id} event={event} />
                ))}
              </ol>
            </Card>
          </div>
        </div>
      </div>

      {action && (
        <CallLogDialog
          action={action}
          callLog={callLog}
          options={options}
          canSearchCustomers={canOpenCustomer}
          onClose={() => setAction(null)}
          onSaved={(next) => {
            setCallLog(next);
            setAction(null);
          }}
        />
      )}
    </ConfigProvider>
  );
}

function Facts({ children }: { readonly children: ReactNode }) {
  return (
    <dl className="m-0 grid grid-cols-[minmax(96px,auto)_minmax(0,1fr)] gap-x-4 gap-y-2">
      {children}
    </dl>
  );
}

function Fact({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  return (
    <>
      <dt className="text-[var(--app-text-secondary)]">{label}</dt>
      <dd className="m-0 min-w-0 break-words">{children}</dd>
    </>
  );
}

/** A name with a number to call and an address to write to. */
function Person({ person }: { readonly person: PersonDetails }) {
  return (
    <span className="flex flex-col">
      <span>{person.name ?? d.noName}</span>
      {person.phone && (
        <a
          href={`tel:${person.phone}`}
          className={`${TAP} self-start`}
        >
          {person.phone}
        </a>
      )}
      {person.email && (
        <a
          href={`mailto:${person.email}`}
          className={`${TAP} self-start break-all`}
        >
          {person.email}
        </a>
      )}
    </span>
  );
}

function SubjectCard({
  callLog,
  companyName,
  canOpenContract,
  onEdit,
  onChange,
}: {
  readonly callLog: CallLogDetail;
  readonly companyName: string;
  readonly canOpenContract: boolean;
  readonly onEdit: () => void;
  readonly onChange: (callLog: CallLogDetail) => void;
}) {
  const { message, modal } = App.useApp();
  const [busy, setBusy] = useState(false);
  const { asset, contract, owner } = callLog;

  async function attach(files: File[]) {
    setBusy(true);
    const result = await uploadCallLogFiles(callLog.id, files);
    setBusy(false);
    if (!result.ok) return void message.error(result.message);
    message.success(m.files.attached);
    onChange(result.data);
  }

  function confirmRemove(file: CallLogFile) {
    modal.confirm({
      title: m.files.removeTitle,
      content: (
        <>
          <FileLabel name={file.fileName} value={file.fileNo} />
          <p className="mt-2 mb-0">{m.files.removeBody}</p>
        </>
      ),
      okText: m.files.removeTitle,
      okButtonProps: { danger: true },
      cancelText: a.dismiss,
      onOk: async () => {
        const result = await writeCallLog(
          `/${callLog.id}/attachments/${file.id}`,
          "DELETE",
        );
        if (!result.ok) return void message.error(result.message);
        message.success(m.files.removed);
        onChange(result.data);
      },
    });
  }

  return (
    <Card
      title={d.subject}
      size="small"
      extra={
        callLog.canManage && (
          <Button type="link" onClick={onEdit}>
            {d.edit}
          </Button>
        )
      }
    >
      <p className="mt-0 mb-4 break-words whitespace-pre-wrap">
        {callLog.detail ?? <Text type="secondary">{d.noDetail}</Text>}
      </p>
      {(callLog.files.length > 0 || callLog.canManage) && (
        <div className="mb-4 flex flex-col items-start gap-2">
          {callLog.files.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {callLog.files.map((file) => (
                <FileChip
                  key={file.id}
                  name={file.fileName}
                  href={`/api/app/call-logs/${callLog.id}/attachments/${file.id}`}
                  below={<FileNo value={file.fileNo} />}
                  onRemove={
                    file.canRemove ? () => confirmRemove(file) : undefined
                  }
                />
              ))}
            </div>
          )}
          {callLog.canManage && (
            <AttachButton
              taken={callLog.files.map((file) => file.fileName)}
              busy={busy}
              onPick={(files) => void attach(files)}
            />
          )}
        </div>
      )}
      <Facts>
        <Fact label={m.fields.type}>{callLog.type.name}</Fact>
        {callLog.channel && (
          <Fact label={m.fields.channel}>{callLog.channel.name}</Fact>
        )}
        <Fact label={m.fields.contactedAt}>{when(callLog.contactedAt)}</Fact>
        <Fact label={m.fields.owner}>
          {owner ? (
            <Person person={{ ...owner, name: owner.displayName }} />
          ) : (
            m.none
          )}
        </Fact>
        {callLog.workType && (
          <Fact label={m.fields.workType}>{callLog.workType.name}</Fact>
        )}
        {callLog.appointmentAt && (
          <Fact label={m.fields.appointmentAt}>
            {when(callLog.appointmentAt)}
          </Fact>
        )}
        {callLog.contractId && (
          <Fact label={m.fields.contract}>
            {contract ? (
              <>
                {canOpenContract ? (
                  <Link
                    href={ROUTES.contractDetail(contract.id)}
                    className={TAP}
                  >
                    {contract.contractNo}
                  </Link>
                ) : (
                  contract.contractNo
                )}
                <Text type="secondary" className="block text-xs">
                  {contract.title}, {contractLine(contract)}
                </Text>
              </>
            ) : (
              <Text type="secondary">{m.hiddenRef}</Text>
            )}
          </Fact>
        )}
        {callLog.assetId && (
          <Fact label={m.fields.asset}>
            {asset ? (
              <>
                {asset.name}
                <Text type="secondary" className="block text-xs">
                  {assetLine(asset)}
                </Text>
              </>
            ) : (
              <Text type="secondary">{m.hiddenRef}</Text>
            )}
          </Fact>
        )}
        <Fact label={m.fields.company}>{companyName}</Fact>
      </Facts>
    </Card>
  );
}

function PeopleCard({
  callLog,
  canOpenCustomer,
}: {
  readonly callLog: CallLogDetail;
  readonly canOpenCustomer: boolean;
}) {
  const { customer, contact, caller, location } = callLog;
  const use = location && locationUse(location);
  return (
    <Card title={d.people} size="small">
      <Facts>
        <Fact label={m.fields.customer}>
          {customer ? (
            canOpenCustomer ? (
              <Link
                href={ROUTES.customerDetail(customer.id)}
                className={TAP}
              >
                {customer.name}
              </Link>
            ) : (
              customer.name
            )
          ) : (
            (callLog.unlistedCustomerName ?? m.unknownCustomer)
          )}
        </Fact>
        {customer && customer.groups.length > 0 && (
          <Fact label={m.fields.group}>{customer.groups.join(", ")}</Fact>
        )}
        {customer && (
          <Fact label={m.fields.branch}>{branchOf(customer)}</Fact>
        )}
        <Fact label={m.fields.contact}>
          {contact.name || contact.phone || contact.email ? (
            <Person person={contact} />
          ) : (
            m.none
          )}
        </Fact>
        <Fact label={m.fields.caller}>
          {caller ? <Person person={caller} /> : m.fields.sameAsContact}
        </Fact>
        {location && (
          <Fact label={m.fields.location}>
            {location.text}
            {use && (
              <Text type="secondary" className="block text-xs">
                {use}
              </Text>
            )}
            <a
              href={mapUrl(location.text)}
              target="_blank"
              rel="noopener noreferrer"
              className={TAP}
            >
              {m.openMap}
            </a>
          </Fact>
        )}
        {callLog.distance !== null && (
          <Fact label={m.changeFields.distance}>
            {m.kilometres(callLog.distance)}
          </Fact>
        )}
        {callLog.saleName && (
          <Fact label={m.fields.sale}>{callLog.saleName}</Fact>
        )}
      </Facts>
    </Card>
  );
}

function CommentsCard({
  callLog,
  onChange,
}: {
  readonly callLog: CallLogDetail;
  readonly onChange: (callLog: CallLogDetail) => void;
}) {
  const { message } = App.useApp();
  const [form] = Form.useForm<{ body?: string }>();
  const body = Form.useWatch("body", form);
  const [busy, setBusy] = useState(false);

  async function send() {
    if (!body?.trim()) return;
    setBusy(true);
    const result = await writeCallLog(`/${callLog.id}/comments`, "POST", {
      body,
    });
    setBusy(false);
    if (!result.ok) return void message.error(result.message);
    form.resetFields();
    onChange(result.data);
  }

  return (
    <Card title={d.comments(callLog.comments.length)} size="small">
      {callLog.canComment ? (
        <Form form={form} onFinish={() => void send()}>
          <Form.Item name="body" className="mb-2!">
            <Input.TextArea
              aria-label={d.commentHint}
              placeholder={d.commentHint}
              autoSize={{ minRows: 2, maxRows: 8 }}
              maxLength={2000}
            />
          </Form.Item>
          <div className="flex justify-end">
            <Button
              type="primary"
              htmlType="submit"
              loading={busy}
              disabled={!body?.trim()}
            >
              {d.send}
            </Button>
          </div>
        </Form>
      ) : (
        <Text type="secondary">{d.cannotComment}</Text>
      )}
      {callLog.comments.length > 0 && (
        <ul className="mt-4 mb-0 flex list-none flex-col gap-4 p-0">
          {callLog.comments.map((comment) => (
            <li key={comment.id}>
              <span className="flex flex-wrap items-baseline gap-x-2">
                <Text strong>{comment.author ?? m.system}</Text>
                <Text type="secondary" className="text-xs">
                  {when(comment.createdAt)}
                </Text>
              </span>
              <p className="m-0 break-words whitespace-pre-wrap">
                {comment.body}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

const TIME_FIELDS = ["contacted_at", "appointment_at"];

/** What an event carries, one line each. */
function linesOf({ data }: CallLogEvent): string[] {
  if (!data) return [];
  return [
    data.reason,
    data.result ?? undefined,
    data.note,
    ...(data.names ?? []),
    ...(data.changes ?? []).map((change) => {
      const field = m.changeFields[change.field] ?? change.field;
      if (!("from" in change)) return m.changeHidden(field);
      const text = (value: string | null | undefined) =>
        !value
          ? m.changeEmpty
          : TIME_FIELDS.includes(change.field)
            ? when(value)
            : value;
      return m.change(field, text(change.from), text(change.to));
    }),
  ].filter((line): line is string => Boolean(line));
}

function TimelineRow({ event }: { readonly event: CallLogEvent }) {
  const title = m.events[event.type] ?? event.type;
  return (
    <li className="relative border-s border-[var(--app-border)] ps-4 pb-4 last:border-transparent last:pb-0">
      <span
        aria-hidden
        className="absolute top-1.5 -start-[5px] size-[9px] rounded-full border-2 border-[var(--app-primary)] bg-[var(--app-surface)]"
      />
      <span className="flex flex-wrap items-baseline justify-between gap-x-2">
        <Text strong>
          {event.data?.at ? `${title} ${when(event.data.at)}` : title}
        </Text>
        <Text type="secondary" className="text-xs">
          {when(event.createdAt)}
        </Text>
      </span>
      <Text type="secondary" className="block text-xs">
        {event.actor ?? m.system}
      </Text>
      {linesOf(event).map((line, index) => (
        <span
          key={index}
          className="mt-1 block text-[13px] break-words whitespace-pre-wrap"
        >
          {line}
        </span>
      ))}
    </li>
  );
}
