"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Alert,
  App,
  Button,
  Card,
  ConfigProvider,
  DatePicker,
  Form,
  Grid,
  Input,
  Radio,
} from "antd";
import Text from "antd/es/typography/Text";
import dayjs, { type Dayjs } from "dayjs";
import type { CoordinationOptions } from "@/lib/api/call-logs/types";
import type { TicketAssignees } from "@/lib/api/tickets/types";
import { messages } from "@/lib/messages";
import { ROUTES } from "@/lib/routes";
import {
  uploadCallLogFiles,
  uploadTicketFiles,
  writeCallLog,
  writeTicket,
} from "./api";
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
  contactBodyOf,
  customerDefaults,
  isRegistered,
  type CallLogValues,
  type PickedCustomer,
} from "./record-values";
import { CustomerField } from "./customer-field";
import { CustomerPanel } from "./customer-panel";
import { when } from "./format";
import {
  AssigneeField,
  assigneeBody,
  DueBox,
  JobFields,
  OnsiteField,
  RefTicketField,
  RequestedAtField,
  TicketMessageField,
} from "./ticket-fields";
import { Summary } from "./summary";
import { readJob, type JobValues } from "./ticket-job";

const m = messages.callLogs;
const t = messages.tickets;

const OUTCOMES = ["close", "follow", "ticket"] as const;
type Outcome = (typeof OUTCOMES)[number];
interface Values extends CallLogValues, JobValues {
  outcome: Outcome;
  result?: string;
  follow_up_at?: Dayjs | null;
  requested_at?: Dayjs | null;
  assignee?: string;
  ref_ticket_id?: string;
  onsite_contact?: string;
  message?: string;
}

const nineOClock = (day: Dayjs) =>
  day.hour(9).minute(0).second(0).millisecond(0);
/** Next Monday, a week ahead when today is one. */
const nextMonday = () => {
  const today = dayjs();
  return nineOClock(today.add((8 - today.day()) % 7 || 7, "day"));
};

/**
 * Who called, what about, and how it ended — saved in one go. The same form
 * opens a Ticket on its own (`direct`): then the end is who should do it.
 */
export function RecordForm({
  direct = false,
  options,
  assignees,
  canSearchCustomers,
  canReadTickets,
}: {
  readonly direct?: boolean;
  readonly options: CoordinationOptions;
  /** `null` = this person may not open a Ticket. */
  readonly assignees: TicketAssignees | null;
  readonly canSearchCustomers: boolean;
  readonly canReadTickets: boolean;
}) {
  const router = useRouter();
  const { message } = App.useApp();
  const { followUpMinutes } = options.notices;
  const isPhone = Grid.useBreakpoint().md === false;
  const [form] = Form.useForm<Values>();
  const [customer, setCustomer] = useState<PickedCustomer | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const picked = Form.useWatch("outcome", form) ?? "close";
  const outcome = direct ? "ticket" : picked;
  const typeId = Form.useWatch("type_id", form);
  const type = options.types.find((each) => each.id === typeId);
  const needsResult = type?.requiresResult ?? true;
  const registered = isRegistered(customer) ? customer : null;

  function pickCustomer(next: PickedCustomer | null) {
    const before = registered?.id;
    setCustomer(next);
    if (isRegistered(next)) form.setFieldsValue(customerDefaults(next));
    else if (before)
      form.setFieldsValue({
        location_id: undefined,
        asset_id: undefined,
        contract_id: undefined,
      });
  }

  /** The product already named on the Call log is the likely one for the Ticket. */
  function suggestProduct() {
    if (!form.getFieldValue("job_work_type_id"))
      form.setFieldValue(
        "job_work_type_id",
        form.getFieldValue("work_type_id"),
      );
  }

  /** What the Ticket adds to the shared fields. */
  function ticketBody(values: Values) {
    const job = readJob(options, values);
    return {
      job: "body" in job ? job.body : null,
      assignee: assigneeBody(values.assignee),
      ref_ticket_id: values.ref_ticket_id ?? null,
      onsite_contact: values.onsite_contact,
    };
  }

  /** The record is saved whatever happens to its files; its own page can take them again. */
  async function uploaded(
    upload: () => Promise<{ ok: boolean; message?: string }>,
    failed: (reason: string) => string,
  ): Promise<void> {
    if (!files.length) return;
    const result = await upload();
    if (!result.ok) message.error(failed(result.message ?? ""));
  }

  async function saveTicket(values: Values) {
    const result = await writeTicket("", "POST", {
      ...contactBodyOf(values, customer),
      ...ticketBody(values),
      requested_at: values.requested_at?.toISOString(),
    });
    if (!result.ok) return result.message;
    const { id, ticketNo } = result.data;
    message.success(t.form.saved(ticketNo));
    await uploaded(
      () => uploadTicketFiles(id, files, "request"),
      (reason) => t.form.filesFailed(ticketNo, reason),
    );
    router.push(canReadTickets ? ROUTES.ticketDetail(id) : ROUTES.callLogs);
    return null;
  }

  async function saveCallLog(values: Values) {
    const result = await writeCallLog("", "POST", {
      ...callLogBodyOf(values, customer),
      outcome,
      ...(outcome === "close" ? { result: values.result } : {}),
      ...(outcome === "follow"
        ? { follow_up_at: values.follow_up_at?.toISOString() ?? null }
        : {}),
      ...(outcome === "ticket"
        ? {
            ticket: {
              ...ticketBody(values),
              appointment_at: values.appointment_at?.toISOString() ?? null,
              message: values.message,
            },
          }
        : {}),
    });
    if (!result.ok) return result.message;

    const { id, callLogNo, followUpAt, ticket } = result.data;
    message.success(
      ticket
        ? m.form.savedTicket(ticket.ticketNo)
        : outcome === "close"
          ? m.form.savedClosed(callLogNo)
          : followUpAt && followUpMinutes !== null
            ? m.form.savedReminder(
                callLogNo,
                when(
                  dayjs(followUpAt)
                    .subtract(followUpMinutes, "minute")
                    .toDate(),
                ),
              )
            : m.form.savedOpen(callLogNo),
    );
    let failed = false;
    await uploaded(
      () => uploadCallLogFiles(id, files),
      (reason) => {
        failed = true;
        return m.form.filesFailed(callLogNo, reason);
      },
    );
    router.push(
      failed
        ? ROUTES.callLogDetail(id)
        : ticket?.id
          ? ROUTES.ticketDetail(ticket.id)
          : outcome === "follow"
            ? ROUTES.callLogs
            : `${ROUTES.callLogs}?tab=mine&status=all`,
    );
    return null;
  }

  async function save() {
    // Everything, not only what is on screen: ข้อมูลเพิ่มเติม may be folded.
    const values = form.getFieldsValue(true) as Values;
    setBusy(true);
    setError(null);
    const problem = await (direct ? saveTicket(values) : saveCallLog(values));
    if (!problem) return;
    setBusy(false);
    setError(problem);
  }

  return (
    <ConfigProvider
      theme={isPhone ? { token: { controlHeight: 44 } } : undefined}
    >
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <Card>
          <Form
            form={form}
            layout="vertical"
            disabled={busy}
            scrollToFirstError={{ focus: true }}
            initialValues={{
              contacted_at: dayjs(),
              requested_at: dayjs(),
              channel_id: options.channels[0]?.id,
              outcome: "close",
            }}
            onFinish={() => void save()}
          >
            {error && (
              <Alert
                className="mb-4!"
                type="error"
                showIcon
                title={m.form.saveFailed}
                description={error}
              />
            )}

            <SectionTitle>{m.form.who}</SectionTitle>
            <div className="grid grid-cols-1 gap-x-4 md:grid-cols-6">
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
              {registered && (
                <details className="group mb-4 md:col-span-6 lg:hidden">
                  <Summary>
                    {registered.openTickets
                      ? m.customerPanel.summaryTickets(
                          registered.openTickets.total,
                        )
                      : m.customerPanel.summary(
                          registered.recentCallLogs.length,
                        )}
                  </Summary>
                  <CustomerPanel customer={registered} />
                </details>
              )}
            </div>

            <SectionTitle>{m.form.what}</SectionTitle>
            <div className="grid grid-cols-1 gap-x-4 md:grid-cols-6">
              <ChannelField options={options} />
              {!direct && (
                <>
                  <TypeField options={options} span="md:col-span-2" />
                  <ContactedAtField />
                </>
              )}
              <SubjectFields />
              <Form.Item className="md:col-span-6" label={m.fields.files}>
                <PendingFiles files={files} onChange={setFiles} />
              </Form.Item>
              <details className="group mb-4 md:col-span-6">
                <Summary>{m.form.more}</Summary>
                <div className="mt-3 grid grid-cols-1 gap-x-4 md:grid-cols-6">
                  <LocationFields customer={customer} />
                  <PersonFields
                    prefix="caller"
                    label={direct ? t.fields.requester : m.fields.caller}
                    placeholder={m.fields.sameAsContact}
                    customer={customer}
                  />
                  {outcome !== "ticket" && (
                    <>
                      <AppointmentField span="md:col-span-3" />
                      <WorkTypeField options={options} span="md:col-span-3" />
                    </>
                  )}
                  <CustomerRefFields customer={customer} />
                </div>
              </details>
            </div>

            <SectionTitle>{direct ? t.form.forWhom : m.form.end}</SectionTitle>
            {!direct && (
              <div className="mb-3 flex flex-wrap items-center gap-3">
                <Form.Item name="outcome" noStyle>
                  <Radio.Group
                    aria-label={m.form.end}
                    optionType="button"
                    options={OUTCOMES.filter(
                      (value) => value !== "ticket" || assignees,
                    ).map((value) => ({
                      value,
                      label: m.form.outcome[value],
                    }))}
                    onChange={(event) => {
                      if (event.target.value === "ticket") suggestProduct();
                    }}
                  />
                </Form.Item>
                <Text type="secondary">{m.form.outcomeHint[outcome]}</Text>
              </div>
            )}
            {outcome === "ticket" && assignees && (
              <div className="grid grid-cols-1 gap-x-4 md:grid-cols-6">
                <JobFields
                  options={options}
                  incidentFirst={type?.name.startsWith("Incident")}
                />
                <AssigneeField assignees={assignees} />
                <AppointmentField span="md:col-span-3" />
                <DueBox options={options} />
                {!direct && <TicketMessageField />}
                <details className="group mb-4 md:col-span-6">
                  <Summary>{t.form.more}</Summary>
                  <div className="mt-3 grid grid-cols-1 gap-x-4 md:grid-cols-6">
                    {direct && <RequestedAtField />}
                    {canReadTickets && <RefTicketField />}
                    <OnsiteField />
                    <Text type="secondary" className="text-xs md:col-span-6">
                      {t.form.later}
                    </Text>
                  </div>
                </details>
              </div>
            )}
            {outcome === "close" && (
              <Form.Item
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
                  autoSize={{ minRows: 2, maxRows: 10 }}
                  maxLength={5000}
                  placeholder={
                    needsResult ? m.form.resultHint : m.form.resultOptional
                  }
                />
              </Form.Item>
            )}
            {outcome === "follow" && (
              <>
                <div className="flex flex-wrap items-end gap-2">
                  <Form.Item
                    className="mb-0! w-full md:w-72"
                    name="follow_up_at"
                    label={m.form.followUpAt}
                  >
                    <DatePicker {...DATE_TIME} />
                  </Form.Item>
                  <Button
                    onClick={() =>
                      form.setFieldValue("follow_up_at", nextMonday())
                    }
                  >
                    {m.form.nextMonday}
                  </Button>
                  <Button
                    onClick={() =>
                      form.setFieldValue(
                        "follow_up_at",
                        nineOClock(dayjs().add(7, "day")),
                      )
                    }
                  >
                    {m.form.nextWeek}
                  </Button>
                </div>
                <Text type="secondary" className="mt-2 mb-4 block">
                  {m.form.followUpHint(followUpMinutes)}
                </Text>
              </>
            )}

            <div className="flex justify-end gap-2 border-t border-[var(--app-border-soft)] pt-4">
              <Button
                onClick={() =>
                  router.push(direct ? ROUTES.tickets : ROUTES.callLogs)
                }
              >
                {m.form.cancel}
              </Button>
              <Button type="primary" htmlType="submit" loading={busy}>
                {direct ? t.form.save : m.form.save[outcome]}
              </Button>
            </div>
          </Form>
        </Card>

        {registered && (
          <Card
            className="hidden! lg:block!"
            title={m.customerPanel.title}
            size="small"
          >
            <CustomerPanel customer={registered} />
          </Card>
        )}
      </div>
    </ConfigProvider>
  );
}

function SectionTitle({ children }: { readonly children: string }) {
  return <h2 className="mt-2 mb-3 text-base font-semibold">{children}</h2>;
}
