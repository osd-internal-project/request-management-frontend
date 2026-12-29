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
import { ChevronRight } from "lucide-react";
import type { CallLogFormOptions } from "@/lib/api/call-logs/types";
import { messages } from "@/lib/messages";
import { ROUTES } from "@/lib/routes";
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
  isRegistered,
  type CallLogValues,
  type PickedCustomer,
} from "./call-log-values";
import { CustomerField } from "./customer-field";
import { CustomerPanel } from "./customer-panel";
import { when } from "./format";

const m = messages.callLogs;
const REMIND_BEFORE_MINUTES = 15;

type Outcome = "close" | "follow";
interface Values extends CallLogValues {
  outcome: Outcome;
  result?: string;
  follow_up_at?: Dayjs | null;
}

const nineOClock = (day: Dayjs) =>
  day.hour(9).minute(0).second(0).millisecond(0);
/** Next Monday, a week ahead when today is one. */
const nextMonday = () => {
  const today = dayjs();
  return nineOClock(today.add((8 - today.day()) % 7 || 7, "day"));
};

/** บันทึก Call log: who called, what about, and how it ended — saved in one go. */
export function CallLogForm({
  options,
  canSearchCustomers,
}: {
  readonly options: CallLogFormOptions;
  readonly canSearchCustomers: boolean;
}) {
  const router = useRouter();
  const { message } = App.useApp();
  const isPhone = Grid.useBreakpoint().md === false;
  const [form] = Form.useForm<Values>();
  const [customer, setCustomer] = useState<PickedCustomer | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const outcome = Form.useWatch("outcome", form) ?? "close";
  const typeId = Form.useWatch("type_id", form);
  const needsResult =
    options.types.find((type) => type.id === typeId)?.requiresResult ?? true;
  const registered = isRegistered(customer) ? customer : null;

  /** A registered customer brings its first contact and place; nothing of the last one stays. */
  function pickCustomer(next: PickedCustomer | null) {
    const before = registered?.id;
    setCustomer(next);
    if (!isRegistered(next)) {
      if (before)
        form.setFieldsValue({
          location_id: undefined,
          asset_id: undefined,
          contract_id: undefined,
        });
      return;
    }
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

  async function save(values: Values) {
    setBusy(true);
    setError(null);
    const closing = values.outcome === "close";
    const result = await writeCallLog("", "POST", {
      // Everything, not only what is on screen: ข้อมูลเพิ่มเติม may be folded.
      ...bodyOf({ ...form.getFieldsValue(true), ...values }, customer),
      outcome: values.outcome,
      ...(closing
        ? { result: values.result }
        : { follow_up_at: values.follow_up_at?.toISOString() ?? null }),
    });
    if (!result.ok) {
      setBusy(false);
      setError(result.message);
      return;
    }

    const { id, callLogNo, followUpAt } = result.data;
    if (files.length) {
      const uploaded = await uploadCallLogFiles(id, files);
      if (!uploaded.ok) {
        // Saved already: its own page is where the files can be tried again.
        message.error(m.form.filesFailed(callLogNo, uploaded.message));
        router.push(ROUTES.callLogDetail(id));
        return;
      }
    }
    message.success(
      closing
        ? m.form.savedClosed(callLogNo)
        : followUpAt
          ? m.form.savedReminder(
              callLogNo,
              when(
                dayjs(followUpAt)
                  .subtract(REMIND_BEFORE_MINUTES, "minute")
                  .toDate(),
              ),
            )
          : m.form.savedOpen(callLogNo),
    );
    router.push(
      closing ? `${ROUTES.callLogs}?tab=mine&status=all` : ROUTES.callLogs,
    );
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
              channel_id: options.channels[0]?.id,
              outcome: "close",
            }}
            onFinish={(values) => void save(values)}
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
                    {m.customerPanel.summary(registered.recentCallLogs.length)}
                  </Summary>
                  <CustomerPanel customer={registered} />
                </details>
              )}
            </div>

            <SectionTitle>{m.form.what}</SectionTitle>
            <div className="grid grid-cols-1 gap-x-4 md:grid-cols-6">
              <ChannelField options={options} />
              <TypeField options={options} span="md:col-span-2" />
              <ContactedAtField />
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
                    label={m.fields.caller}
                    placeholder={m.fields.sameAsContact}
                    customer={customer}
                  />
                  <AppointmentField span="md:col-span-3" />
                  <WorkTypeField options={options} span="md:col-span-3" />
                  <CustomerRefFields customer={customer} />
                </div>
              </details>
            </div>

            <SectionTitle>{m.form.end}</SectionTitle>
            <div className="mb-3 flex flex-wrap items-center gap-3">
              <Form.Item name="outcome" noStyle>
                <Radio.Group
                  aria-label={m.form.end}
                  optionType="button"
                  options={(["close", "follow"] as const).map((value) => ({
                    value,
                    label: m.form.outcome[value],
                  }))}
                />
              </Form.Item>
              <Text type="secondary">{m.form.outcomeHint[outcome]}</Text>
            </div>
            {outcome === "close" ? (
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
            ) : (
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
                  {m.form.followUpHint}
                </Text>
              </>
            )}

            <div className="flex justify-end gap-2 border-t border-[var(--app-border-soft)] pt-4">
              <Button onClick={() => router.push(ROUTES.callLogs)}>
                {m.form.cancel}
              </Button>
              <Button type="primary" htmlType="submit" loading={busy}>
                {m.form.save[outcome]}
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

/** Folds the `<details className="group">` it heads. */
function Summary({ children }: { readonly children: string }) {
  return (
    <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 font-medium text-[var(--app-primary)] md:min-h-0 [&::-webkit-details-marker]:hidden">
      <ChevronRight
        size={16}
        aria-hidden
        className="transition-transform group-open:rotate-90"
      />
      {children}
    </summary>
  );
}

function SectionTitle({ children }: { readonly children: string }) {
  return <h2 className="mt-2 mb-3 text-base font-semibold">{children}</h2>;
}
