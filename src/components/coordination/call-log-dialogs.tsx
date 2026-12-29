"use client";

import { useEffect, useState } from "react";
import { Alert, App, DatePicker, Form, Input, Modal } from "antd";
import Text from "antd/es/typography/Text";
import dayjs, { type Dayjs } from "dayjs";
import { appApi, type ClientResult } from "@/lib/api/client";
import type {
  CallLogDetail,
  CallLogFormOptions,
  CustomerContext,
} from "@/lib/api/call-logs/types";
import { messages } from "@/lib/messages";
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
} from "./call-log-fields";
import {
  bodyOf,
  customerOf,
  isRegistered,
  valuesOf,
  type CallLogValues,
  type PickedCustomer,
} from "./call-log-values";
import { CustomerField } from "./customer-field";

const m = messages.callLogs;
const a = m.actions;

export type CallLogAction =
  | "close"
  | "followUp"
  | "followedUp"
  | "cancel"
  | "edit";

interface Values extends CallLogValues {
  result?: string;
  note?: string;
  reason?: string;
  follow_up_at?: Dayjs | null;
}

interface DialogProps {
  readonly action: CallLogAction;
  readonly callLog: CallLogDetail;
  readonly options: CallLogFormOptions;
  readonly canSearchCustomers: boolean;
  readonly onClose: () => void;
  readonly onSaved: (callLog: CallLogDetail) => void;
}

const titleOf = (action: CallLogAction, callLog: CallLogDetail) =>
  ({
    close: a.close,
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
  canSearchCustomers,
  onClose,
  onSaved,
}: DialogProps) {
  const { message } = App.useApp();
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

  // The register's current contacts, places, contracts and assets of the
  // customer on the record. Without them the form still holds what is saved.
  const customerId = callLog.customer?.id;
  const loadCustomer = action === "edit" && canSearchCustomers && customerId;
  useEffect(() => {
    if (!loadCustomer) return;
    let live = true;
    void appApi<CustomerContext>(`coordination/customers/${loadCustomer}`).then(
      (result) => {
        if (!live || !result.ok) return;
        setCustomer((now) =>
          isRegistered(now) && now.id === result.data.id ? result.data : now,
        );
      },
    );
    return () => {
      live = false;
    };
  }, [loadCustomer]);

  function pickCustomer(next: PickedCustomer | null) {
    setCustomer(next);
    if (!isRegistered(next)) return;
    const [contact] = next.contacts;
    form.setFieldsValue({
      contact_name: contact?.name ?? "",
      contact_phone: contact?.phone ?? "",
      contact_email: contact?.email ?? "",
      caller_name: "",
      caller_phone: "",
      caller_email: "",
      location_id: next.locations[0]?.id,
      asset_id: undefined,
      contract_id: undefined,
    });
  }

  function send(values: Values): Promise<ClientResult<CallLogDetail>> {
    const path = `/${callLog.id}`;
    switch (action) {
      case "close":
        return writeCallLog(`${path}/close`, "POST", { result: values.result });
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
          ...bodyOf(values, customer),
          ...(closed ? { result: values.result, reason: values.reason } : {}),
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
        ? a.done.closeWithFollowUp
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
      width={action === "edit" ? 760 : 520}
      title={titleOf(action, callLog)}
      okText={
        action === "close" ? a.close : action === "cancel" ? a.cancelTitle : a.save
      }
      okButtonProps={{ danger: action === "cancel" }}
      cancelText={a.dismiss}
      confirmLoading={busy}
      onOk={() => form.submit()}
      onCancel={onClose}
    >
      <Form
        form={form}
        layout="vertical"
        scrollToFirstError={{ focus: true }}
        initialValues={
          action === "edit"
            ? { ...valuesOf(callLog), result: callLog.result ?? "" }
            : {
                follow_up_at: callLog.followUpAt
                  ? dayjs(callLog.followUpAt)
                  : null,
              }
        }
        onFinish={(values) => void submit(values)}
      >
        {error && <Alert className="mb-4!" type="error" showIcon title={error} />}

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

        {action === "followUp" && (
          <Form.Item
            name="follow_up_at"
            label={m.form.followUpAt}
            rules={[{ required: true, message: a.requireFollowUp }]}
            extra={a.followUpHint}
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
            {closed && resultField}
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
