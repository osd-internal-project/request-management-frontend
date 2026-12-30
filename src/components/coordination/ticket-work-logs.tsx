"use client";

import { useState } from "react";
import { App, Button, DatePicker, Form, Input, Select } from "antd";
import Text from "antd/es/typography/Text";
import dayjs, { type Dayjs } from "dayjs";
import type { CoordinationOptions } from "@/lib/api/call-logs/types";
import type { TicketDetail, TicketWorkLog } from "@/lib/api/tickets/types";
import { messages } from "@/lib/messages";
import { uploadTicketFiles, writeTicket } from "./api";
import { PendingFiles } from "./attachments";
import { period, workingTime } from "./format";
import { choicesOf } from "./list-parts";
import { DATE_TIME } from "./record-fields";
import { FileList } from "./record-parts";
import { Summary } from "./summary";

const m = messages.tickets;
const w = m.workLog;
const MINUTE_MS = 60_000;

/** Work done in stretches. Optional, so it stays folded under the result. */
export function WorkLogs({
  ticket,
  options,
  canAdd,
  onRemoveFile,
  onSaved,
}: {
  readonly ticket: TicketDetail;
  readonly options: CoordinationOptions;
  readonly canAdd: boolean;
  readonly onRemoveFile: (fileId: string) => Promise<boolean>;
  readonly onSaved: (ticket: TicketDetail) => void;
}) {
  const { workLogs } = ticket;
  const [editing, setEditing] = useState<TicketWorkLog | null>(null);
  if (!workLogs.length && !canAdd) return null;
  const minutes = workLogs.reduce((sum, log) => sum + log.minutes, 0);
  const title = workLogs.length
    ? w.total(workLogs.length, workingTime(minutes * MINUTE_MS))
    : w.none;

  return (
    <details className="group border-t border-[var(--app-border-soft)] pt-3">
      <Summary hint={canAdd ? w.optional : undefined}>{title}</Summary>
      {workLogs.length > 0 && (
        <ul className="mt-3 mb-0 flex list-none flex-col p-0">
          <li
            aria-hidden
            className="hidden gap-4 pb-1 text-xs text-[var(--app-text-secondary)] md:grid md:grid-cols-[150px_minmax(0,1fr)_90px_120px]"
          >
            <span>{w.columns.period}</span>
            <span>{w.columns.what}</span>
            <span>{w.columns.spent}</span>
            <span>{w.columns.by}</span>
          </li>
          {workLogs.map((log) => (
            <li
              key={log.id}
              className="grid grid-cols-1 gap-x-4 gap-y-1 border-t border-[var(--app-border-soft)] py-2 md:grid-cols-[150px_minmax(0,1fr)_90px_120px]"
            >
              <span>{period(log.startedAt, log.endedAt)}</span>
              <span className="flex min-w-0 flex-col gap-1 break-words">
                {log.type.name}
                {log.note && (
                  <Text type="secondary" className="text-xs">
                    {log.note}
                  </Text>
                )}
                <FileList
                  files={log.files}
                  base={`tickets/${ticket.id}`}
                  onRemove={onRemoveFile}
                />
              </span>
              <span>{workingTime(log.minutes * MINUTE_MS)}</span>
              <span>
                {log.userName}
                {canAdd && log.canEdit && (
                  <Button
                    type="link"
                    className="px-1!"
                    onClick={() => setEditing(log)}
                  >
                    {w.edit}
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {canAdd && (
        <WorkLogForm
          // A fresh form for each entry edited, and after each one saved.
          key={editing?.id ?? `new-${workLogs.length}`}
          ticket={ticket}
          options={options}
          editing={editing}
          onDone={() => setEditing(null)}
          onSaved={onSaved}
        />
      )}
    </details>
  );
}

interface Values {
  type_id?: string;
  started_at?: Dayjs | null;
  ended_at?: Dayjs | null;
  note?: string;
}

function WorkLogForm({
  ticket,
  options,
  editing,
  onDone,
  onSaved,
}: {
  readonly ticket: TicketDetail;
  readonly options: CoordinationOptions;
  readonly editing: TicketWorkLog | null;
  readonly onDone: () => void;
  readonly onSaved: (ticket: TicketDetail) => void;
}) {
  const { message } = App.useApp();
  const [form] = Form.useForm<Values>();
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const typeId = Form.useWatch("type_id", form);
  const needsNote =
    options.workLogTypes.find((type) => type.id === typeId)?.requiresNote ??
    false;
  const types =
    editing && !options.workLogTypes.some(({ id }) => id === editing.type.id)
      ? [...options.workLogTypes, editing.type]
      : options.workLogTypes;
  const last = ticket.workLogs.at(-1)?.endedAt;

  async function submit(values: Values) {
    setBusy(true);
    const result = await writeTicket<{ id: string; ticket: TicketDetail }>(
      `/${ticket.id}/work-logs${editing ? `/${editing.id}` : ""}`,
      editing ? "PATCH" : "POST",
      {
        type_id: values.type_id,
        started_at: values.started_at?.toISOString(),
        ended_at: values.ended_at?.toISOString(),
        note: values.note,
      },
    );
    if (!result.ok) {
      setBusy(false);
      message.error(result.message);
      return;
    }
    let saved = result.data.ticket;
    if (files.length) {
      const uploaded = await uploadTicketFiles(
        ticket.id,
        files,
        "result",
        result.data.id,
      );
      if (uploaded.ok) saved = uploaded.data;
      else message.error(m.dialog.filesFailed(uploaded.message));
    }
    setBusy(false);
    message.success(w.saved);
    onDone();
    onSaved(saved);
  }

  return (
    <Form
      form={form}
      layout="vertical"
      disabled={busy}
      className="mt-3!"
      initialValues={
        editing
          ? {
              type_id: editing.type.id,
              started_at: dayjs(editing.startedAt),
              ended_at: dayjs(editing.endedAt),
              note: editing.note ?? "",
            }
          : { started_at: last ? dayjs(last) : null, ended_at: dayjs() }
      }
      onFinish={(values) => void submit(values)}
    >
      <div className="grid grid-cols-1 gap-x-4 md:grid-cols-6">
        <Form.Item
          className="md:col-span-6"
          name="type_id"
          label={w.columns.what}
          rules={[{ required: true, message: w.pick }]}
        >
          <Select
            showSearch={{ optionFilterProp: "label" }}
            placeholder={w.pick}
            options={choicesOf(types)}
          />
        </Form.Item>
        <Form.Item
          className="md:col-span-3"
          name="started_at"
          label={w.start}
          rules={[{ required: true, message: w.requireStart }]}
        >
          <DatePicker {...DATE_TIME} />
        </Form.Item>
        <Form.Item
          className="md:col-span-3"
          name="ended_at"
          label={w.end}
          dependencies={["started_at"]}
          rules={[
            { required: true, message: w.requireEnd },
            ({ getFieldValue }) => ({
              validator: (_, end: Dayjs | null) => {
                const start = getFieldValue("started_at") as Dayjs | null;
                if (end && start && !end.isAfter(start))
                  return Promise.reject(new Error(w.endFirst));
                if (end?.isAfter(dayjs()))
                  return Promise.reject(new Error(w.future));
                return Promise.resolve();
              },
            }),
          ]}
        >
          <DatePicker {...DATE_TIME} />
        </Form.Item>
        <Form.Item
          className="md:col-span-6"
          name="note"
          label={w.note}
          rules={[
            {
              required: needsNote,
              whitespace: needsNote,
              message: w.requireNote,
            },
          ]}
        >
          <Input maxLength={1000} />
        </Form.Item>
      </div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PendingFiles
          files={files}
          taken={editing?.files.map((file) => file.fileName)}
          onChange={setFiles}
        />
        <span className="ms-auto flex gap-2">
          {editing && <Button onClick={onDone}>{w.cancelEdit}</Button>}
          <Button htmlType="submit" loading={busy}>
            {editing ? w.saveEdit : w.add}
          </Button>
        </span>
      </div>
    </Form>
  );
}
