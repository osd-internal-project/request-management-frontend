"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { App, Button, Card, Form, Input } from "antd";
import Text from "antd/es/typography/Text";
import Title from "antd/es/typography/Title";
import { FileLabel, FileNo } from "@/components/ui/file-no";
import type { ClientResult } from "@/lib/api/client";
import type {
  ContactRecord,
  PersonDetails,
  RecordChange,
  RecordComment,
  RecordFile,
  StaffContact,
} from "@/lib/api/call-logs/types";
import { messages } from "@/lib/messages";
import { ROUTES } from "@/lib/routes";
import { AttachButton, FileChip } from "./attachments";
import {
  assetLine,
  branchOf,
  contractLine,
  locationUse,
  mapUrl,
  when,
} from "./format";

/** The parts a Call log's page and a Ticket's page are both built from. */
const m = messages.callLogs;
const d = m.detail;

/** A link in running text, tall enough for a finger on a phone. */
export const TAP = "inline-flex min-h-11 items-center md:min-h-0";

/** The next moves above the title; on a phone, a bar pinned to the bottom. */
export function RecordHeader({
  title,
  tags,
  actions,
}: {
  readonly title: string;
  readonly tags: ReactNode;
  readonly actions: readonly ReactNode[];
}) {
  return (
    <>
      {actions.length > 0 && (
        <div className="flex flex-wrap gap-2 max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-20 max-md:border-t max-md:border-[var(--app-border)] max-md:bg-[var(--app-surface)] max-md:p-3 max-md:pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {actions}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Title level={4} className="mb-0! min-w-0 break-words">
          {title}
        </Title>
        <span className="flex flex-wrap items-center gap-2">{tags}</span>
      </div>
    </>
  );
}

export function Facts({ children }: { readonly children: ReactNode }) {
  return (
    <dl className="m-0 grid grid-cols-[minmax(96px,auto)_minmax(0,1fr)] gap-x-4 gap-y-2">
      {children}
    </dl>
  );
}

export function Fact({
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

/** Many short facts side by side, each under its label. */
export function FactGrid({ children }: { readonly children: ReactNode }) {
  return (
    <dl className="m-0 grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
      {children}
    </dl>
  );
}

export function GridFact({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-[var(--app-text-secondary)]">{label}</dt>
      <dd className="m-0 break-words">{children}</dd>
    </div>
  );
}

/** A name with a number to call and an address to write to. */
export function Person({ person }: { readonly person: PersonDetails }) {
  return (
    <span className="flex flex-col">
      <span>{person.name ?? d.noName}</span>
      {person.phone && (
        <a href={`tel:${person.phone}`} className={`${TAP} self-start`}>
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

export const Staff = ({ person }: { readonly person: StaffContact | null }) =>
  person ? <Person person={{ ...person, name: person.displayName }} /> : m.none;

const Hidden = () => <Text type="secondary">{m.hiddenRef}</Text>;

export function ContractFact({
  record: { contract, contractId },
  canOpen,
}: {
  readonly record: ContactRecord;
  readonly canOpen: boolean;
}) {
  if (!contractId) return null;
  return (
    <GridFact label={m.fields.contract}>
      {contract ? (
        <>
          {canOpen ? (
            <Link href={ROUTES.contractDetail(contract.id)} className={TAP}>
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
        <Hidden />
      )}
    </GridFact>
  );
}

export function AssetFact({
  record: { asset, assetId },
}: {
  readonly record: ContactRecord;
}) {
  if (!assetId) return null;
  return (
    <GridFact label={m.fields.asset}>
      {asset ? (
        <>
          {asset.name}
          <Text type="secondary" className="block text-xs">
            {assetLine(asset)}
          </Text>
        </>
      ) : (
        <Hidden />
      )}
    </GridFact>
  );
}

export function PeopleCard({
  record,
  callerLabel,
  onsiteContact,
  canOpenCustomer,
}: {
  readonly record: ContactRecord;
  /** What the person who called is called here. */
  readonly callerLabel: string;
  readonly onsiteContact?: string | null;
  readonly canOpenCustomer: boolean;
}) {
  const { customer, contact, caller, location } = record;
  const use = location && locationUse(location);
  return (
    <Card title={d.people} size="small">
      <Facts>
        <Fact label={m.fields.customer}>
          {customer ? (
            canOpenCustomer ? (
              <Link href={ROUTES.customerDetail(customer.id)} className={TAP}>
                {customer.name}
              </Link>
            ) : (
              customer.name
            )
          ) : (
            (record.unlistedCustomerName ?? m.unknownCustomer)
          )}
        </Fact>
        {customer && customer.groups.length > 0 && (
          <Fact label={m.fields.group}>{customer.groups.join(", ")}</Fact>
        )}
        {customer && <Fact label={m.fields.branch}>{branchOf(customer)}</Fact>}
        <Fact label={m.fields.contact}>
          {contact.name || contact.phone || contact.email ? (
            <Person person={contact} />
          ) : (
            m.none
          )}
        </Fact>
        {onsiteContact && (
          <Fact label={messages.tickets.fields.onsite}>{onsiteContact}</Fact>
        )}
        <Fact label={callerLabel}>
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
        {record.distance !== null && (
          <Fact label={m.changeFields.distance}>
            {m.kilometres(record.distance)}
          </Fact>
        )}
        {record.saleName && (
          <Fact label={m.fields.sale}>{record.saleName}</Fact>
        )}
      </Facts>
    </Card>
  );
}

type ShownFile = Pick<RecordFile, "id" | "fileName" | "fileNo"> &
  Partial<Pick<RecordFile, "canRemove">>;

/** Stored files, with a remove button on the viewer's own while that is allowed. */
export function FileList({
  files,
  base,
  onRemove,
}: {
  readonly files: readonly ShownFile[];
  /** The record's API path, `tickets/<id>`. */
  readonly base: string;
  readonly onRemove?: (fileId: string) => Promise<boolean>;
}) {
  const { modal } = App.useApp();
  if (!files.length) return null;

  const confirm = (file: ShownFile) =>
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
      cancelText: m.actions.dismiss,
      onOk: () => onRemove?.(file.id),
    });

  return (
    <div className="flex flex-wrap gap-2">
      {files.map((file) => (
        <FileChip
          key={file.id}
          name={file.fileName}
          href={`/api/app/${base}/attachments/${file.id}`}
          below={<FileNo value={file.fileNo} />}
          onRemove={
            onRemove && file.canRemove ? () => confirm(file) : undefined
          }
        />
      ))}
    </div>
  );
}

/** Files on the record and, for whoever may add to them, the attach button. */
export function FileSection({
  files,
  base,
  label,
  onRemove,
  onAttach,
}: {
  readonly files: readonly RecordFile[];
  readonly base: string;
  readonly label?: string;
  readonly onRemove: (fileId: string) => Promise<boolean>;
  /** Absent when this viewer may not attach. */
  readonly onAttach?: (files: File[]) => Promise<boolean>;
}) {
  const [busy, setBusy] = useState(false);
  if (!files.length && !onAttach) return null;
  return (
    <div className="flex flex-col items-start gap-2">
      <FileList files={files} base={base} onRemove={onRemove} />
      {onAttach && (
        <AttachButton
          label={label}
          taken={files.map((file) => file.fileName)}
          busy={busy}
          onPick={async (picked) => {
            setBusy(true);
            await onAttach(picked);
            setBusy(false);
          }}
        />
      )}
    </div>
  );
}

export function CommentsCard({
  comments,
  canComment,
  closedText,
  onSend,
}: {
  readonly comments: readonly RecordComment[];
  readonly canComment: boolean;
  /** Why no more comments can be added. */
  readonly closedText: string;
  readonly onSend: (body: string) => Promise<boolean>;
}) {
  const [form] = Form.useForm<{ body?: string }>();
  const body = Form.useWatch("body", form);
  const [busy, setBusy] = useState(false);

  async function send() {
    if (!body?.trim()) return;
    setBusy(true);
    const sent = await onSend(body);
    setBusy(false);
    if (sent) form.resetFields();
  }

  return (
    <Card title={d.comments(comments.length)} size="small">
      {canComment ? (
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
        <Text type="secondary">{closedText}</Text>
      )}
      {comments.length > 0 && (
        <ul className="mt-4 mb-0 flex list-none flex-col gap-4 p-0">
          {comments.map((comment) => (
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

const TIME_FIELDS = [
  "contacted_at",
  "requested_at",
  "appointment_at",
  "due_at",
];

/** `วันนัด: ไม่ระบุ → จ. 28 ธ.ค. 09:00 น.` */
export function changeLine(
  change: RecordChange,
  names: Record<string, string> = m.changeFields,
): string {
  const field = names[change.field] ?? change.field;
  if (!("from" in change)) return m.changeHidden(field);
  const text = (value: string | null | undefined) =>
    !value
      ? m.changeEmpty
      : TIME_FIELDS.includes(change.field)
        ? when(value)
        : value;
  return m.change(field, text(change.from), text(change.to));
}

export type Tone = "neutral" | "good" | "bad";
const DOT: Record<Tone, string> = {
  neutral: "border-[var(--app-primary)]",
  good: "border-[var(--app-success)]",
  bad: "border-[var(--app-danger)]",
};

export interface TimelineItem {
  id: string;
  title: string;
  actor: string | null;
  createdAt: string;
  /** `ใหม่ → กำลังทำ` */
  move?: string;
  lines: readonly string[];
  tone?: Tone;
}

export function TimelineCard({
  items,
}: {
  readonly items: readonly TimelineItem[];
}) {
  return (
    <Card title={d.timeline} size="small">
      <ol className="m-0 flex list-none flex-col p-0">
        {items.map((item) => (
          <li
            key={item.id}
            className="relative border-s border-[var(--app-border)] ps-4 pb-4 last:border-transparent last:pb-0"
          >
            <span
              aria-hidden
              className={`absolute top-1.5 -start-[5px] size-[9px] rounded-full border-2 bg-[var(--app-surface)] ${DOT[item.tone ?? "neutral"]}`}
            />
            <span className="flex flex-wrap items-baseline justify-between gap-x-2">
              <Text strong>{item.title}</Text>
              <Text type="secondary" className="text-xs">
                {when(item.createdAt)}
              </Text>
            </span>
            <Text type="secondary" className="block text-xs">
              {[item.actor ?? m.system, item.move].filter(Boolean).join(" · ")}
            </Text>
            {item.lines.map((line, index) => (
              <span
                key={index}
                className="mt-1 block text-[13px] break-words whitespace-pre-wrap"
              >
                {line}
              </span>
            ))}
          </li>
        ))}
      </ol>
    </Card>
  );
}

/**
 * The record on screen: what the last write answered with, until the server
 * reads it again. Keeping one refreshes the pages too, so that going back never
 * shows, or saves over it with, what stood there before.
 */
export function useRecord<T>(initial: T) {
  const router = useRouter();
  const [record, setRecord] = useState(initial);
  const [read, setRead] = useState(initial);
  if (read !== initial) {
    setRead(initial);
    setRecord(initial);
  }
  function keep(next: T) {
    setRecord(next);
    router.refresh();
  }
  return { record, keep };
}

/** Runs a write, keeps the record it answers with, and says what went wrong otherwise. */
export function useRecordWrite<T>(onChange: (record: T) => void) {
  const { message } = App.useApp();
  const router = useRouter();
  return async (
    write: Promise<ClientResult<T>>,
    done?: string,
  ): Promise<boolean> => {
    const result = await write;
    if (!result.ok) {
      message.error(result.message);
      // Somebody else moved it first: show how it stands now.
      if (result.code === "CONFLICT") router.refresh();
      return false;
    }
    if (done) message.success(done);
    onChange(result.data);
    return true;
  };
}
