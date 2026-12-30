"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, App, DatePicker, Form, Input, Modal } from "antd";
import Text from "antd/es/typography/Text";
import dayjs, { type Dayjs } from "dayjs";
import type { ClientResult } from "@/lib/api/client";
import type {
  CallLogDetail,
  CoordinationOptions,
} from "@/lib/api/call-logs/types";
import { messages } from "@/lib/messages";
import type { TicketAssignees } from "@/lib/api/tickets/types";
import { uploadCallLogFiles, writeCallLog } from "./api";
import { PendingFiles } from "./attachments";
import {
  AppointmentField,
  ChannelField,
  ContactedAtField,
  CustomerRefFields,
  DATE_TIME,
  LocationFields,
  PersonFields,
  SubjectFields,
  TypeField,
  WorkTypeField,
} from "./record-fields";
import {
  callLogBodyOf,
  callLogValuesOf,
  afterPick,
  customerOf,
  type CallLogValues,
  type PickedCustomer,
} from "./record-values";
import { CustomerField } from "./customer-field";
import { STAYS_OPEN } from "./dialog";
import {
  AssigneeField,
  assigneeBody,
  DueBox,
  JobFields,
  TicketMessageField,
} from "./ticket-fields";
import { readJob, type JobValues } from "./ticket-job";
import { useCurrentCustomer } from "./use-current-customer";

const m = messages.callLogs;
const a = m.actions;

export type CallLogAction =
  "close" | "openTicket" | "followUp" | "followedUp" | "cancel" | "edit";

interface Values extends CallLogValues, JobValues {
  assignee?: string;
  message?: string;
  result?: string;
  note?: string;
  reason?: string;
  follow_up_at?: Dayjs | null;
}

interface DialogProps {
  readonly action: CallLogAction;
  readonly callLog: CallLogDetail;
  readonly options: CoordinationOptions;
  readonly assignees: TicketAssignees | null;
  readonly canSearchCustomers: boolean;
  readonly onClose: () => void;
  readonly onSaved: (callLog: CallLogDetail) => void;
}

const titleOf = (action: CallLogAction, callLog: CallLogDetail) =>
  ({
    close: a.close,
    openTicket: a.openTicket,
    followUp: callLog.followUpAt ? a.moveFollowUp : a.setFollowUp,
    followedUp: a.followedUp,
    cancel: a.cancelTitle,
    edit: a.editTitle,
  })[action];

/** Mounted per opening, so nothing typed for one action shows up in the next. */
export function CallLogDialog({
  action,
  callLog,
  options,
  assignees,
  canSearchCustomers,
  onClose,
  onSaved,
}: DialogProps) {
  const { message } = App.useApp();
  const router = useRouter();
  const [form] = Form.useForm<Values>();
  const [customer, setCustomer] = useState(() => customerOf(callLog));
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const typeId = Form.useWatch("type_id", form) ?? callLog.type.id;
  const needsResult = (
    options.types.find((type) => type.id === typeId) ?? callLog.type
  ).requiresResult;
  const closed = callLog.status === "closed";
  // Handed on: the result is the Ticket's.
  const reports = closed && !callLog.ticket;

  useCurrentCustomer(
    action === "edit" && canSearchCustomers ? callLog.customer?.id : undefined,
    setCustomer,
  );

  function pickCustomer(next: PickedCustomer | null) {
    setCustomer(next);
    form.setFieldsValue(afterPick(customer, next, form.getFieldsValue()));
  }

  function send(values: Values): Promise<ClientResult<CallLogDetail>> {
    const path = `/${callLog.id}`;
    switch (action) {
      case "close":
        return writeCallLog(`${path}/close`, "POST", { result: values.result });
      case "openTicket": {
        const job = readJob(options, values);
        return writeCallLog(`${path}/open-ticket`, "POST", {
          job: "body" in job ? job.body : null,
          assignee: assigneeBody(values.assignee),
          appointment_at: values.appointment_at?.toISOString() ?? null,
          message: values.message,
        });
      }
      case "followUp":
        return writeCallLog(`${path}/follow-up`, "POST", {
          follow_up_at: values.follow_up_at?.toISOString(),
        });
      case "followedUp":
        return writeCallLog(`${path}/followed-up`, "POST", {
          note: values.note,
        });
      case "cancel":
        return writeCallLog(`${path}/cancel`, "POST", {
          reason: values.reason,
        });
      case "edit":
        return writeCallLog(path, "PATCH", {
          ...callLogBodyOf(values, customer),
          ...(closed ? { reason: values.reason } : {}),
          ...(reports ? { result: values.result } : {}),
        });
    }
  }

  async function submit(values: Values) {
    setBusy(true);
    setError(null);
    let result = await send(values);
    if (!result.ok) {
      setBusy(false);
      setError(result.message);
      // Somebody else moved it first: the page behind shows how it stands now.
      if (result.code === "CONFLICT") router.refresh();
      return;
    }
    const saved = result.data;
    if (files.length) {
      result = await uploadCallLogFiles(callLog.id, files);
      if (!result.ok) {
        message.error(m.form.filesFailed(callLog.callLogNo, result.message));
        onSaved(saved);
        return;
      }
    }
    message.success(
      action === "close" && callLog.followUpAt
        ? a.done.closeWithFollowUp(options.notices.followUpMinutes)
        : a.done[action],
    );
    onSaved(result.data);
  }

  const resultField = (
    <Form.Item
      className="md:col-span-6"
      name="result"
      label={m.fields.result}
      rules={[
        {
          required: needsResult,
          whitespace: needsResult,
          message: m.form.requireResult,
        },
      ]}
    >
      <Input.TextArea
        autoSize={{ minRows: 3, maxRows: 10 }}
        maxLength={5000}
        placeholder={needsResult ? m.form.resultHint : m.form.resultOptional}
      />
    </Form.Item>
  );

  return (
    <Modal
      open
      width={action === "edit" || action === "openTicket" ? 760 : 520}
      title={titleOf(action, callLog)}
      okText={
        action === "close"
          ? a.close
          : action === "cancel"
            ? a.cancelTitle
            : action === "openTicket"
              ? a.openTicket
              : a.save
      }
      okButtonProps={{ danger: action === "cancel" }}
      cancelText={a.dismiss}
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
          action === "edit"
            ? { ...callLogValuesOf(callLog), result: callLog.result ?? "" }
            : {
                job_work_type_id: callLog.workType?.id,
                appointment_at: callLog.appointmentAt
                  ? dayjs(callLog.appointmentAt)
                  : null,
                follow_up_at: callLog.followUpAt
                  ? dayjs(callLog.followUpAt)
                  : null,
              }
        }
        onFinish={(values) => void submit(values)}
      >
        {error && (
          <Alert className="mb-4!" type="error" showIcon title={error} />
        )}

        {action === "close" && (
          <>
            {resultField}
            <Form.Item label={m.fields.files}>
              <PendingFiles
                files={files}
                taken={callLog.files.map((file) => file.fileName)}
                onChange={setFiles}
              />
            </Form.Item>
          </>
        )}

        {action === "openTicket" && assignees && (
          <>
            <Text type="secondary" className="mb-4 block">
              {a.openTicketHint}
            </Text>
            <div className="grid grid-cols-1 gap-x-4 md:grid-cols-6">
              <JobFields
                options={options}
                incidentFirst={callLog.type.name.startsWith("Incident")}
              />
              <AssigneeField assignees={assignees} />
              <AppointmentField span="md:col-span-3" />
              <DueBox options={options} />
              <TicketMessageField />
            </div>
          </>
        )}

        {action === "followUp" && (
          <Form.Item
            name="follow_up_at"
            label={m.form.followUpAt}
            rules={[{ required: true, message: a.requireFollowUp }]}
            extra={a.followUpHint(options.notices.followUpMinutes)}
          >
            <DatePicker {...DATE_TIME} />
          </Form.Item>
        )}

        {action === "followedUp" && (
          <Form.Item
            name="note"
            label={a.note}
            rules={[
              { required: true, whitespace: true, message: a.requireNote },
            ]}
          >
            <Input.TextArea
              autoSize={{ minRows: 3, maxRows: 10 }}
              maxLength={5000}
            />
          </Form.Item>
        )}

        {action === "cancel" && <ReasonField label={a.reason} />}

        {action === "edit" && (
          <div className="grid grid-cols-1 gap-x-4 md:grid-cols-6">
            <SubjectFields />
            <TypeField
              options={options}
              current={callLog.type}
              span="md:col-span-6"
            />
            <ChannelField options={options} current={callLog.channel} />
            <ContactedAtField />
            <AppointmentField span="md:col-span-2" />
            <WorkTypeField
              options={options}
              current={callLog.workType}
              span="md:col-span-6"
            />
            {reports && resultField}
            <Text strong className="mb-3 md:col-span-6">
              {m.detail.people}
            </Text>
            <Form.Item className="md:col-span-6" label={m.fields.customer}>
              <CustomerField
                value={customer}
                canSearch={canSearchCustomers}
                onChange={pickCustomer}
              />
            </Form.Item>
            <PersonFields
              prefix="contact"
              label={m.fields.contact}
              customer={customer}
            />
            <PersonFields
              prefix="caller"
              label={m.fields.caller}
              placeholder={m.fields.sameAsContact}
              customer={customer}
            />
            <LocationFields customer={customer} current={callLog} />
            <CustomerRefFields customer={customer} current={callLog} />
            {closed && (
              <div className="md:col-span-6">
                <ReasonField label={a.editReason} />
              </div>
            )}
          </div>
        )}
      </Form>
    </Modal>
  );
}

function ReasonField({ label }: { readonly label: string }) {
  return (
    <Form.Item
      name="reason"
      label={label}
      rules={[
        { required: true, whitespace: true, message: m.form.requireReason },
      ]}
    >
      <Input.TextArea autoSize={{ minRows: 1, maxRows: 4 }} maxLength={500} />
    </Form.Item>
  );
}
