"use client";

import { useState } from "react";
import {
  Button,
  Card,
  Form,
  Input,
  InputNumber,
  Select,
  type FormInstance,
} from "antd";
import Text from "antd/es/typography/Text";
import type {
  CoordinationOptions,
  NamedOption,
} from "@/lib/api/call-logs/types";
import type { TicketDetail } from "@/lib/api/tickets/types";
import { messages } from "@/lib/messages";
import { uploadTicketFiles, writeTicket } from "./api";
import { choicesOf } from "./list-parts";
import { FileSection, type useRecordWrite } from "./record-parts";
import { ReportView } from "./ticket-report-view";
import { WorkLogs } from "./ticket-work-logs";

const m = messages.tickets;
const r = m.report;

export interface ReportValues {
  cause_id?: string;
  problem?: string;
  solution_type_id?: string;
  solution?: string;
  result?: string;
  work_hours?: number | null;
  sub_status_id?: string;
}

/** Hours from the Work Logs, until somebody types their own. */
const loggedHours = (ticket: TicketDetail): number | null => {
  const minutes = ticket.workLogs.reduce((sum, log) => sum + log.minutes, 0);
  return minutes ? Math.round((minutes / 60) * 100) / 100 : null;
};

export const reportValuesOf = (ticket: TicketDetail): ReportValues => {
  const { report } = ticket;
  return {
    cause_id: report.cause?.id,
    problem: report.problem ?? "",
    solution_type_id: report.solutionType?.id,
    solution: report.solution ?? "",
    result: report.result ?? "",
    work_hours: report.workHours ?? loggedHours(ticket),
    sub_status_id: ticket.subStatus?.id,
  };
};

export const reportBody = (values: ReportValues) => ({
  cause_id: values.cause_id ?? null,
  problem: values.problem,
  solution_type_id: values.solution_type_id ?? null,
  solution: values.solution,
  result: values.result,
  work_hours: values.work_hours ?? null,
});

/** ผลการทำงาน: a form for whoever holds the work, the finished words for everyone else. */
export function ReportCard({
  ticket,
  options,
  form,
  save,
  onChange,
}: {
  readonly ticket: TicketDetail;
  readonly options: CoordinationOptions;
  /** Owned by the page: ทำเสร็จ at the top reads what is typed here. */
  readonly form: FormInstance<ReportValues>;
  readonly save: ReturnType<typeof useRecordWrite<TicketDetail>>;
  readonly onChange: (ticket: TicketDetail) => void;
}) {
  const canReport = ticket.actions.includes("report");
  const base = `tickets/${ticket.id}`;

  if (ticket.status === "new")
    return (
      <Card title={m.detail.report} size="small">
        <Text type="secondary">
          {ticket.actions.includes("receive")
            ? m.detail.receiveFirst
            : m.detail.notReceived}
        </Text>
      </Card>
    );

  return (
    <Card title={m.detail.report} size="small">
      <div className="flex flex-col gap-4">
        {canReport ? (
          <ReportForm
            ticket={ticket}
            options={options}
            form={form}
            save={save}
          />
        ) : (
          <ReportView
            base={base}
            report={ticket.report}
            resultFiles={ticket.resultFiles}
            closingFiles={ticket.closingFiles}
          />
        )}
        <WorkLogs
          ticket={ticket}
          options={options}
          canAdd={canReport}
          onSaved={(next) => {
            // The hours follow the Work Logs while nobody has typed over them.
            const typed =
              form.isFieldTouched("work_hours") ||
              next.report.workHours !== null;
            if (!typed) form.setFieldValue("work_hours", loggedHours(next));
            onChange(next);
          }}
        />
      </div>
    </Card>
  );
}

function ReportForm({
  ticket,
  options,
  form,
  save,
}: {
  readonly ticket: TicketDetail;
  readonly options: CoordinationOptions;
  readonly form: FormInstance<ReportValues>;
  readonly save: ReturnType<typeof useRecordWrite<TicketDetail>>;
}) {
  const [busy, setBusy] = useState(false);
  const { report, subStatus } = ticket;
  const kept = (list: readonly NamedOption[], current: NamedOption | null) =>
    choicesOf(
      current && !list.some((each) => each.id === current.id)
        ? [...list, current]
        : list,
    );

  async function submit(values: ReportValues) {
    setBusy(true);
    await save(
      writeTicket(`/${ticket.id}/report`, "PATCH", {
        ...reportBody(values),
        sub_status_id:
          (ticket.status === "in_progress"
            ? values.sub_status_id
            : subStatus?.id) ?? null,
      }),
      r.saved,
    );
    setBusy(false);
  }

  return (
    <Form
      form={form}
      layout="vertical"
      disabled={busy}
      initialValues={reportValuesOf(ticket)}
      onFinish={(values) => void submit(values)}
    >
      <div className="grid grid-cols-1 gap-x-4 md:grid-cols-6">
        <PickAndTell
          label={r.problem}
          pick="cause_id"
          pickHint={r.pickCause}
          choices={kept(options.causes, report.cause)}
          tell="problem"
          tellHint={r.problemHint}
        />
        <PickAndTell
          label={r.solution}
          pick="solution_type_id"
          pickHint={r.pickSolution}
          choices={kept(options.solutionTypes, report.solutionType)}
          tell="solution"
          tellHint={r.solutionHint}
        />
        <Form.Item className="md:col-span-6" name="result" label={r.result}>
          <Input.TextArea
            autoSize={{ minRows: 2, maxRows: 10 }}
            maxLength={5000}
            placeholder={r.resultHint}
          />
        </Form.Item>
        <Form.Item
          className="md:col-span-3"
          name="work_hours"
          label={r.workHours}
          required
          rules={[
            {
              // Empty is fine while saving for later; ทำเสร็จ asks for it.
              validator: (_, value: number | null) =>
                value === null || value === undefined || value > 0
                  ? Promise.resolve()
                  : Promise.reject(new Error(r.requireHours)),
            },
          ]}
        >
          <InputNumber
            className="w-full!"
            controls={false}
            inputMode="decimal"
            precision={2}
            max={99999}
            formatter={(value) => String(value ?? "")}
          />
        </Form.Item>
        {ticket.status === "in_progress" && (
          <Form.Item
            className="md:col-span-3"
            name="sub_status_id"
            label={m.fields.subStatus}
          >
            <Select
              allowClear
              placeholder={r.pickSubStatus}
              options={kept(
                options.subStatuses.filter(
                  (each) => each.forStatus === "in_progress",
                ),
                subStatus,
              )}
            />
          </Form.Item>
        )}
      </div>
      <FileSection
        files={ticket.resultFiles}
        base={`tickets/${ticket.id}`}
        label={r.attach}
        onRemove={(fileId) =>
          save(
            writeTicket(`/${ticket.id}/attachments/${fileId}`, "DELETE"),
            messages.callLogs.files.removed,
          )
        }
        onAttach={(files) =>
          save(
            uploadTicketFiles(ticket.id, files, "result"),
            messages.callLogs.files.attached,
          )
        }
      />
      <div className="mt-4 flex justify-end">
        <Button htmlType="submit" loading={busy}>
          {r.save}
        </Button>
      </div>
    </Form>
  );
}

/** One label over a pick from the list and a line of the person's own. */
function PickAndTell({
  label,
  pick,
  pickHint,
  choices,
  tell,
  tellHint,
}: {
  readonly label: string;
  readonly pick: keyof ReportValues;
  readonly pickHint: string;
  readonly choices: { value: string; label: string }[];
  readonly tell: keyof ReportValues;
  readonly tellHint: string;
}) {
  return (
    <Form.Item className="md:col-span-6" label={label}>
      <div className="flex flex-col gap-2">
        <Form.Item name={pick} noStyle>
          <Select
            allowClear
            showSearch={{ optionFilterProp: "label" }}
            aria-label={pickHint}
            placeholder={pickHint}
            options={choices}
          />
        </Form.Item>
        <Form.Item name={tell} noStyle>
          <Input.TextArea
            aria-label={label}
            autoSize={{ minRows: 2, maxRows: 10 }}
            maxLength={5000}
            placeholder={tellHint}
          />
        </Form.Item>
      </div>
    </Form.Item>
  );
}
