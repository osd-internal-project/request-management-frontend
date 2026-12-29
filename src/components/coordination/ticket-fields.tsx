"use client";

import { useEffect, useState } from "react";
import { DatePicker, Form, Input, Select } from "antd";
import Text from "antd/es/typography/Text";
import { SearchSelect } from "@/components/ui/search-select";
import { appApi } from "@/lib/api/client";
import type { CoordinationOptions } from "@/lib/api/call-logs/types";
import type {
  TicketAssignees,
  TicketDetail,
  TicketList,
  TicketListItem,
  TicketSla,
} from "@/lib/api/tickets/types";
import { messages } from "@/lib/messages";
import { allowance, when } from "./format";
import { DATE_TIME, workTypeLabel } from "./record-fields";
import type { ContactValues } from "./record-values";
import {
  jobValuesOf,
  OTHER_SYMPTOM,
  readJob,
  REPAIR,
  REQUEST_TYPES,
  symptomsFor,
  type JobProblem,
  type JobValues,
} from "./ticket-job";

const m = messages.tickets;
const f = m.form;
const none = messages.callLogs.none;

const priorityName = (options: CoordinationOptions, id: string | undefined) =>
  options.priorities.find((each) => each.id === id)?.name ?? none;

/** Everything `readJob` looks at, as the form holds it now. */
function useJobValues(): JobValues {
  const form = Form.useFormInstance();
  return {
    job_key: Form.useWatch("job_key", form),
    job_work_type_id: Form.useWatch("job_work_type_id", form),
    job_symptom: Form.useWatch("job_symptom", form),
    job_level: Form.useWatch("job_level", form),
    job_time: Form.useWatch("job_time", form),
    job_priority_id: Form.useWatch("job_priority_id", form),
  };
}

const required = (field: JobProblem) => [
  { required: true, message: f.missing[field] },
];

/**
 * งานประเภทไหน → สินค้า → อาการ. The system fills in the priority and hours from
 * the symptom; only what it cannot know is asked.
 */
export function JobFields({
  options,
  incidentFirst = false,
}: {
  readonly options: CoordinationOptions;
  /** The Call log is about a fault, so Repair is the likely pick. */
  readonly incidentFirst?: boolean;
}) {
  const form = Form.useFormInstance();
  const values = useJobValues();
  const { job_key: key, job_work_type_id: workTypeId } = values;
  const repair = key === REPAIR;
  const symptoms = symptomsFor(options, key, workTypeId);
  const levels = symptoms.get(values.job_symptom ?? "") ?? [];
  const byHand =
    repair &&
    Boolean(workTypeId) &&
    (!symptoms.size || values.job_symptom === OTHER_SYMPTOM);
  const timed = options.jobTypes.find((each) => each.id === values.job_time);
  const jobType = options.jobTypes.find(
    (each) => key && !repair && each.id === key.split("|")[1],
  );
  const asksPriority = !levels.length && (jobType?.priorityIds.length ?? 0) > 1;

  const groups = REQUEST_TYPES.map((type) => ({
    label: type,
    options:
      type === "Incident"
        ? options.jobTypes.some((job) => job.requestTypes.includes(type))
          ? [{ value: REPAIR, label: f.repair }]
          : []
        : options.jobTypes
            .filter((job) => job.requestTypes.includes(type))
            .map((job) => ({ value: `${type}|${job.id}`, label: job.name })),
  })).filter((group) => group.options.length > 0);
  if (incidentFirst)
    groups.sort(
      (a, b) => Number(b.label === "Incident") - Number(a.label === "Incident"),
    );

  /** What was picked under the old job or product no longer applies. */
  const clear = () =>
    form.setFieldsValue({
      job_symptom: undefined,
      job_level: undefined,
      job_time: undefined,
      job_priority_id: undefined,
    });

  const priorities = (ids: readonly string[] = []) =>
    ids.map((id) => ({ value: id, label: priorityName(options, id) }));

  return (
    <>
      <Form.Item
        className="md:col-span-3"
        name="job_key"
        label={f.job}
        rules={required("job_key")}
      >
        <Select
          showSearch={{ optionFilterProp: "label" }}
          placeholder={f.pickJob}
          options={groups}
          onChange={clear}
        />
      </Form.Item>
      <Form.Item
        className="md:col-span-3"
        name="job_work_type_id"
        label={f.workType}
        rules={required("job_work_type_id")}
      >
        <SearchSelect
          placeholder={f.pickWorkType}
          options={options.workTypes.map((each) => ({
            value: each.id,
            label: workTypeLabel(each),
          }))}
          onChange={clear}
        />
      </Form.Item>
      {symptoms.size > 0 && (
        <Form.Item
          className="md:col-span-6"
          name="job_symptom"
          label={repair ? m.fields.symptom : m.fields.subJob}
          rules={repair ? required("job_symptom") : undefined}
        >
          <Select
            allowClear={!repair}
            showSearch={{ optionFilterProp: "label" }}
            placeholder={repair ? f.pickSymptom : f.optional}
            onChange={() =>
              form.setFieldsValue({
                job_level: undefined,
                job_time: undefined,
                job_priority_id: undefined,
              })
            }
            options={[
              ...[...symptoms].map(([name]) => ({ value: name, label: name })),
              ...(repair
                ? [{ value: OTHER_SYMPTOM, label: f.otherSymptom }]
                : []),
            ]}
          />
        </Form.Item>
      )}
      {repair && levels.length === 1 && (
        <Form.Item className="md:col-span-3" label={m.fields.priority}>
          <Input
            readOnly
            value={`${priorityName(options, levels[0].priorityId)} · ${allowance(levels[0].hours, levels[0].coverage)}`}
          />
        </Form.Item>
      )}
      {repair && levels.length > 1 && (
        <Form.Item
          className="md:col-span-3"
          name="job_level"
          label={m.fields.priority}
          rules={required("job_level")}
        >
          <Select
            placeholder={f.pickLevel}
            options={levels.map((level) => ({
              value: level.id,
              label: `${priorityName(options, level.priorityId)} · ${allowance(level.hours, level.coverage)}`,
            }))}
          />
        </Form.Item>
      )}
      {byHand && (
        <>
          <Form.Item
            className="md:col-span-3"
            name="job_time"
            label={f.time}
            rules={required("job_time")}
            extra={symptoms.size ? undefined : f.noSymptoms}
          >
            <Select
              placeholder={f.pickTime}
              options={options.jobTypes
                .filter((job) => job.requestTypes.includes("Incident"))
                .map((job) => ({ value: job.id, label: job.name }))}
              onChange={(id) => {
                const ids =
                  options.jobTypes.find((job) => job.id === id)?.priorityIds ??
                  [];
                form.setFieldValue(
                  "job_priority_id",
                  ids.length === 1 ? ids[0] : undefined,
                );
              }}
            />
          </Form.Item>
          <Form.Item
            className="md:col-span-3"
            name="job_priority_id"
            label={m.fields.priority}
            rules={required("job_priority_id")}
          >
            <Select
              disabled={!timed}
              placeholder={timed ? f.pickLevel : f.timeFirst}
              options={priorities(timed?.priorityIds)}
            />
          </Form.Item>
        </>
      )}
      {asksPriority && (
        <Form.Item
          className="md:col-span-3"
          name="job_priority_id"
          label={m.fields.priority}
          rules={required("job_priority_id")}
        >
          <Select
            placeholder={f.pickLevel}
            options={priorities(jobType?.priorityIds)}
          />
        </Form.Item>
      )}
    </>
  );
}

/** When the work would fall due, before it is saved. The backend knows the holidays. */
export function DueBox({
  options,
  ticket,
}: {
  readonly options: CoordinationOptions;
  /** Editing this one: the clock keeps the start it already has. */
  readonly ticket?: TicketDetail;
}) {
  const form = Form.useFormInstance<ContactValues>();
  const appointment = Form.useWatch("appointment_at", form);
  const job = readJob(options, useJobValues());
  const appointmentAt = appointment?.toISOString();
  const query =
    "body" in job
      ? new URLSearchParams(
          Object.entries({ ...job.body, appointment_at: appointmentAt }).filter(
            (entry): entry is [string, string] => Boolean(entry[1]),
          ),
        ).toString()
      : null;
  const before = ticket && readJob(options, jobValuesOf(options, ticket));
  const same =
    before &&
    "body" in before &&
    "body" in job &&
    JSON.stringify(before.body) === JSON.stringify(job.body) &&
    (ticket.appointmentAt ?? undefined) === appointmentAt;

  const [answer, setAnswer] = useState<{
    query: string;
    sla: TicketSla | null;
    problem?: string;
  } | null>(null);
  useEffect(() => {
    if (!query || same) return;
    let live = true;
    void appApi<{ sla: TicketSla | null }>(`tickets/due-preview?${query}`).then(
      (result) => {
        if (!live) return;
        setAnswer(
          result.ok
            ? { query, sla: result.data.sla }
            : { query, sla: null, problem: result.message },
        );
      },
    );
    return () => {
      live = false;
    };
  }, [query, same]);

  return (
    <div
      className="mb-4 flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 rounded-md bg-[var(--app-surface-sunken)] px-3 py-2 md:col-span-6"
      aria-live="polite"
    >
      {!query ? (
        <Text type="secondary">{m.due.incomplete}</Text>
      ) : same ? (
        <Text type="secondary">{m.due.same}</Text>
      ) : answer?.query !== query ? (
        <Text type="secondary">{m.due.loading}</Text>
      ) : answer.problem ? (
        <Text type="danger">{answer.problem}</Text>
      ) : answer.sla && ticket ? (
        <>
          <span>
            {m.due.newTime}{" "}
            <b className="font-semibold">
              {allowance(answer.sla.hours, answer.sla.coverage)}
            </b>
          </span>
          <Text type="secondary">{m.due.recalculated}</Text>
        </>
      ) : answer.sla ? (
        <>
          <span>
            {m.due.at} <b className="font-semibold">{when(answer.sla.dueAt)}</b>
          </span>
          <Text type="secondary">
            {[
              allowance(answer.sla.hours, answer.sla.coverage),
              answer.sla.coverage === "24" && m.due.every,
              appointmentAt ? m.due.fromAppointment : m.due.fromNow,
            ]
              .filter(Boolean)
              .join(" · ")}
          </Text>
        </>
      ) : (
        <>
          <span>{m.due.none}</span>
          <Text type="secondary">{m.due.noneHint}</Text>
        </>
      )}
    </div>
  );
}

/** `user:<id>` or `team:<id>`, as the field holds it. */
export const assigneeBody = (value: string | undefined) => {
  const [kind, id] = (value ?? "").split(":");
  return kind === "team" ? { org_unit_id: id } : { user_id: id };
};

export const assigneeName = (
  assignees: TicketAssignees,
  value: string | undefined,
) => {
  const [kind, id] = (value ?? "").split(":");
  const list = kind === "team" ? assignees.teams : assignees.people;
  return list.find((each) => each.id === id)?.name ?? none;
};

export function AssigneeField({
  assignees,
  label = f.forWhom,
  requiredText = f.requireAssignee,
  className = "md:col-span-3",
}: {
  readonly assignees: TicketAssignees;
  readonly label?: string;
  readonly requiredText?: string;
  readonly className?: string;
}) {
  return (
    <Form.Item
      className={className}
      name="assignee"
      label={label}
      rules={[{ required: true, message: requiredText }]}
    >
      <Select
        showSearch={{ optionFilterProp: "label" }}
        placeholder={f.pickAssignee}
        options={[
          {
            label: f.people,
            options: assignees.people.map(({ id, name, teamName }) => ({
              value: `user:${id}`,
              label: teamName ? `${name} · ${teamName}` : name,
            })),
          },
          {
            label: f.teams,
            options: assignees.teams.map(({ id, name, empty }) => ({
              value: `team:${id}`,
              label: empty ? f.emptyTeam(name) : name,
              disabled: empty,
            })),
          },
        ]}
      />
    </Form.Item>
  );
}

/** Finds another Ticket this person can see. A number typed by hand is not taken. */
export function RefTicketField({
  current,
}: {
  /** The Ticket being edited: not a choice for itself, and it may hold one already. */
  readonly current?: TicketDetail;
}) {
  const [text, setText] = useState("");
  const [found, setFound] = useState<{
    text: string;
    rows: TicketListItem[];
  } | null>(null);
  const [open, setOpen] = useState(false);
  const wanted = text.trim();

  useEffect(() => {
    if (!open) return;
    let live = true;
    const timer = setTimeout(() => {
      const query = new URLSearchParams({
        tab: "all",
        page_size: "8",
        sort: "-created_at",
        ...(wanted ? { q: wanted } : {}),
      });
      void appApi<TicketList>(`tickets?${query}`).then((result) => {
        if (live && result.ok)
          setFound({ text: wanted, rows: result.data.data });
      });
    }, 300);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [wanted, open]);

  const rows = (found?.rows ?? []).filter((row) => row.id !== current?.id);
  const held = current?.refTicket;
  return (
    <Form.Item
      className="md:col-span-3"
      name="ref_ticket_id"
      label={m.fields.refTicket}
    >
      <Select
        allowClear
        showSearch={{ filterOption: false, onSearch: setText }}
        placeholder={f.findRef}
        onOpenChange={setOpen}
        loading={open && found?.text !== wanted}
        optionLabelProp="title"
        options={[
          ...rows.map((row) => ({
            value: row.id,
            title: `${row.ticketNo} ${row.subject}`,
            label: (
              <span className="block whitespace-normal">
                <span className="block font-medium">{row.subject}</span>
                <span className="block text-xs text-[var(--app-text-secondary)]">
                  {[row.ticketNo, row.customerName, m.status[row.status]]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
            ),
          })),
          ...(held &&
          current.refTicketId &&
          !rows.some((row) => row.id === current.refTicketId)
            ? [
                {
                  value: current.refTicketId,
                  title: held.ticketNo,
                  label: held.ticketNo,
                },
              ]
            : []),
        ]}
      />
    </Form.Item>
  );
}

export function OnsiteField() {
  return (
    <Form.Item
      className="md:col-span-3"
      name="onsite_contact"
      label={m.fields.onsite}
    >
      <Input
        maxLength={255}
        placeholder={messages.callLogs.fields.sameAsContact}
      />
    </Form.Item>
  );
}

export function RequestedAtField() {
  return (
    <Form.Item
      className="md:col-span-3"
      name="requested_at"
      label={m.fields.requestedAt}
      rules={[{ required: true, message: f.requireRequestedAt }]}
    >
      <DatePicker {...DATE_TIME} allowClear={false} />
    </Form.Item>
  );
}

export function TicketMessageField() {
  return (
    <Form.Item className="md:col-span-6" name="message" label={f.message}>
      <Input.TextArea
        autoSize={{ minRows: 2, maxRows: 6 }}
        maxLength={2000}
        placeholder={f.messageHint}
      />
    </Form.Item>
  );
}
