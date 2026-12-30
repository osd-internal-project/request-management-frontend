"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Alert, App, Form, Input, Modal, Select } from "antd";
import Text from "antd/es/typography/Text";
import dayjs, { type Dayjs } from "dayjs";
import type { ClientResult } from "@/lib/api/client";
import type { CoordinationOptions } from "@/lib/api/call-logs/types";
import type {
  TicketAction,
  TicketAssignees,
  TicketDetail,
  TicketStatus,
} from "@/lib/api/tickets/types";
import { messages } from "@/lib/messages";
import { uploadTicketFiles, writeTicket } from "./api";
import { PendingFiles } from "./attachments";
import { CustomerField } from "./customer-field";
import { STAYS_OPEN } from "./dialog";
import { choicesOf } from "./list-parts";
import {
  AppointmentField,
  ChannelField,
  CustomerRefFields,
  LocationFields,
  PersonFields,
  SubjectFields,
} from "./record-fields";
import {
  contactBodyOf,
  contactValuesOf,
  afterPick,
  customerOf,
  type ContactValues,
  type PickedCustomer,
} from "./record-values";
import {
  AssigneeField,
  assigneeBody,
  assigneeName,
  DueBox,
  JobFields,
  OnsiteField,
  RefTicketField,
  RequestedAtField,
} from "./ticket-fields";
import {
  jobValuesOf,
  readJob,
  withTicketChoices,
  type JobValues,
} from "./ticket-job";
import { reportBody, type ReportValues } from "./ticket-report";
import { useCurrentCustomer } from "./use-current-customer";

const m = messages.tickets;
const g = m.dialog;
const none = messages.callLogs.none;

/** Actions that ask something first; รับงาน and กลับมาทำ go straight through. */
export type TicketDialogAction = Exclude<
  TicketAction,
  "receive" | "resume" | "attach" | "report"
>;

interface Values extends ContactValues, JobValues {
  reason?: string;
  sub_status_id?: string;
  summary?: string;
  assignee?: string;
  requested_at?: Dayjs | null;
  ref_ticket_id?: string;
  onsite_contact?: string;
}

/** The sub-status list each dialog offers. */
const SUB_STATUS_FOR: Partial<Record<TicketDialogAction, TicketStatus>> = {
  hold: "on_hold",
  finish: "finished",
  complete: "completed",
  cancel: "cancelled",
};

/** Mounted per opening, so nothing typed for one action shows up in the next. */
export function TicketDialog({
  action,
  ticket,
  options: offered,
  assignees,
  report,
  canSearchCustomers,
  onClose,
  onSaved,
}: {
  readonly action: TicketDialogAction;
  readonly ticket: TicketDetail;
  readonly options: CoordinationOptions;
  readonly assignees: TicketAssignees;
  /** What stands in the report form, sent along with ทำเสร็จ. */
  readonly report: () => ReportValues;
  readonly canSearchCustomers: boolean;
  readonly onClose: () => void;
  /** `null` = handed to somebody else, and out of this person's sight. */
  readonly onSaved: (ticket: TicketDetail | null) => void;
}) {
  const { message } = App.useApp();
  const router = useRouter();
  const [form] = Form.useForm<Values>();
  const [customer, setCustomer] = useState(() => customerOf(ticket));
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const editing = action === "edit";
  const options = editing ? withTicketChoices(offered, ticket) : offered;
  const subStatuses = options.subStatuses.filter(
    (each) => each.forStatus === SUB_STATUS_FOR[action],
  );
  const opener = ticket.opener?.displayName ?? g.opener;
  const holder = ticket.assignee?.displayName ?? ticket.team?.name ?? none;

  useCurrentCustomer(
    editing && canSearchCustomers ? ticket.customer?.id : undefined,
    setCustomer,
  );

  function pickCustomer(next: PickedCustomer | null) {
    setCustomer(next);
    form.setFieldsValue(afterPick(customer, next, form.getFieldsValue()));
  }

  async function send(
    values: Values,
  ): Promise<ClientResult<TicketDetail | null>> {
    const path = `/${ticket.id}`;
    switch (action) {
      case "edit": {
        const job = readJob(options, values);
        return writeTicket(path, "PATCH", {
          ...contactBodyOf(values, customer),
          job: "body" in job ? job.body : null,
          requested_at: values.requested_at?.toISOString(),
          ref_ticket_id: values.ref_ticket_id ?? null,
          onsite_contact: values.onsite_contact,
        });
      }
      case "assign": {
        const result = await writeTicket<{ ticket: TicketDetail | null }>(
          `${path}/assign`,
          "POST",
          { ...assigneeBody(values.assignee), reason: values.reason },
        );
        return result.ok ? { ok: true, data: result.data.ticket } : result;
      }
      case "finish":
        return writeTicket(`${path}/finish`, "POST", {
          ...reportBody(report()),
          sub_status_id: values.sub_status_id ?? null,
        });
      default:
        return writeTicket(`${path}/${action}`, "POST", {
          ...("reason" in values ? { reason: values.reason } : {}),
          ...("sub_status_id" in values
            ? { sub_status_id: values.sub_status_id ?? null }
            : {}),
          ...("summary" in values ? { summary: values.summary } : {}),
        });
    }
  }

  async function submit(values: Values) {
    setBusy(true);
    setError(null);
    // Closing files go up first: once closed, nothing more can be attached.
    if (files.length) {
      const uploaded = await uploadTicketFiles(ticket.id, files, "closing");
      if (!uploaded.ok) {
        setBusy(false);
        setError(g.filesFailed(uploaded.message));
        return;
      }
      setFiles([]);
    }
    const result = await send(values);
    if (!result.ok) {
      setBusy(false);
      setError(result.message);
      // Somebody else moved it first: the page behind shows how it stands now.
      if (result.code === "CONFLICT") router.refresh();
      return;
    }
    message.success(
      action === "assign"
        ? m.done.assign(assigneeName(assignees, values.assignee))
        : m.done[action],
    );
    onSaved(result.data);
  }

  const body: Record<TicketDialogAction, ReactNode> = {
    hold: (
      <>
        <SubStatusField choices={subStatuses} none={g.unlistedSubStatus} />
        <ReasonField
          label={g.reason}
          extra={g.holdHint}
          // Either one will do.
          needed={(get) => !get("sub_status_id")}
          message={g.requireHold}
        />
      </>
    ),
    finish: (
      <>
        <p className="mt-0">{g.finishHint(opener, options.notices.finished)}</p>
        <SubStatusField choices={subStatuses} none={g.noSubStatus} />
      </>
    ),
    complete: (
      <>
        <SubStatusField choices={subStatuses} none={g.noSubStatus} />
        <Form.Item name="summary" label={g.summary}>
          <Input.TextArea
            autoSize={{ minRows: 2, maxRows: 10 }}
            maxLength={5000}
            placeholder={g.summaryHint}
          />
        </Form.Item>
        <Form.Item label={messages.callLogs.fields.files}>
          <PendingFiles
            files={files}
            taken={[
              ...ticket.requestFiles,
              ...ticket.resultFiles,
              ...ticket.closingFiles,
            ].map((file) => file.fileName)}
            onChange={setFiles}
          />
        </Form.Item>
      </>
    ),
    reopen: <ReasonField label={g.whatToFix} message={g.requireFix} />,
    return: (
      <ReasonField
        label={g.whatMissing}
        message={g.requireFix}
        placeholder={g.whatMissingHint}
        extra={g.returnHint(opener)}
      />
    ),
    resubmit: (
      <ReasonField
        label={g.whatFixed}
        message={g.requireFixed}
        extra={g.resubmitHint(holder)}
      />
    ),
    assign: (
      <>
        <AssigneeField
          assignees={assignees}
          className=""
          label={g.newAssignee}
          requiredText={g.requireNewAssignee}
        />
        <ReasonField label={g.reason} extra={g.assignHint} />
      </>
    ),
    cancel: (
      <>
        <SubStatusField choices={subStatuses} none={g.noSubStatus} />
        <ReasonField label={g.reason} />
      </>
    ),
    edit: (
      <div className="grid grid-cols-1 gap-x-4 md:grid-cols-6">
        <SubjectFields />
        <JobFields options={options} />
        <AppointmentField span="md:col-span-3" />
        <RequestedAtField />
        <DueBox options={options} ticket={ticket} />
        <ChannelField
          options={options}
          current={ticket.channel}
          span="md:col-span-3"
        />
        <RefTicketField current={ticket} />
        <OnsiteField />
        <Text strong className="mb-3 md:col-span-6">
          {messages.callLogs.detail.people}
        </Text>
        <Form.Item
          className="md:col-span-6"
          label={messages.callLogs.fields.customer}
        >
          <CustomerField
            value={customer}
            canSearch={canSearchCustomers}
            onChange={pickCustomer}
          />
        </Form.Item>
        <PersonFields
          prefix="contact"
          label={messages.callLogs.fields.contact}
          customer={customer}
        />
        <PersonFields
          prefix="caller"
          label={m.fields.requester}
          placeholder={messages.callLogs.fields.sameAsContact}
          customer={customer}
        />
        <LocationFields customer={customer} current={ticket} />
        <CustomerRefFields customer={customer} current={ticket} />
      </div>
    ),
  };

  return (
    <Modal
      open
      width={editing ? 760 : 520}
      title={m.actions[action]}
      okText={g.ok[action]}
      okButtonProps={{ danger: action === "cancel" }}
      cancelText={g.dismiss}
      confirmLoading={busy}
      onOk={() => form.submit()}
      onCancel={busy ? undefined : onClose}
      {...STAYS_OPEN}
    >
      <Form
        form={form}
        layout="vertical"
        scrollToFirstError={{ focus: true }}
        initialValues={
          editing
            ? {
                ...contactValuesOf(ticket),
                ...jobValuesOf(options, ticket),
                requested_at: dayjs(ticket.requestedAt),
                ref_ticket_id: ticket.refTicketId ?? undefined,
                onsite_contact: ticket.onsiteContact ?? "",
              }
            : {
                // The usual one stands first on the list.
                sub_status_id:
                  action === "finish" || action === "complete"
                    ? subStatuses[0]?.id
                    : undefined,
              }
        }
        onFinish={(values) => void submit(values)}
      >
        {error && (
          <Alert className="mb-4!" type="error" showIcon title={error} />
        )}
        {body[action]}
      </Form>
    </Modal>
  );
}

function SubStatusField({
  choices,
  none: placeholder,
}: {
  readonly choices: readonly { id: string; name: string }[];
  readonly none: string;
}) {
  return (
    <Form.Item name="sub_status_id" label={m.fields.subStatus}>
      <Select
        allowClear
        showSearch={{ optionFilterProp: "label" }}
        placeholder={placeholder}
        options={choicesOf(choices)}
      />
    </Form.Item>
  );
}

function ReasonField({
  label,
  message = g.requireReason,
  placeholder,
  extra,
  needed = () => true,
}: {
  readonly label: string;
  readonly message?: string;
  readonly placeholder?: string;
  readonly extra?: string;
  readonly needed?: (get: (field: string) => unknown) => boolean;
}) {
  return (
    <Form.Item
      name="reason"
      label={label}
      extra={extra}
      dependencies={["sub_status_id"]}
      rules={[
        ({ getFieldValue }) => ({
          validator: (_, value?: string) =>
            value?.trim() || !needed(getFieldValue)
              ? Promise.resolve()
              : Promise.reject(new Error(message)),
        }),
      ]}
    >
      <Input.TextArea
        autoSize={{ minRows: 2, maxRows: 8 }}
        maxLength={1000}
        placeholder={placeholder}
      />
    </Form.Item>
  );
}
