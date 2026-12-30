"use client";

import { useState } from "react";
import {
  Alert,
  App,
  Checkbox,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
} from "antd";
import Text from "antd/es/typography/Text";
import { SearchSelect } from "@/components/ui/search-select";
import { STAYS_OPEN } from "@/components/coordination/dialog";
import { adminApi, type ClientResult } from "@/lib/api/client";
import type {
  CoordinationSettings,
  Coverage,
  SubStatusOf,
  SymptomLevel,
} from "@/lib/api/coordination/types";
import { messages } from "@/lib/messages";
import {
  categoryPath,
  PRODUCT_LEVEL,
  toAmount,
  toHours,
  type SettingList,
  type SettingRow,
} from "./setting-lists";

const m = messages.coordinationSettings;
const d = m.dialog;

/** Request Type names are data the backend checks, not wording. */
const INCIDENT = "Incident";
const REQUEST_TYPES = [
  "Service",
  INCIDENT,
  "Preventive Maintenance",
  "Internal Job",
];
const MAX_HOURS = 9999;

export interface PersonChoice {
  readonly id: string;
  readonly name: string;
  readonly unit: string | null;
}

interface Time {
  amount?: number | null;
  coverage: Coverage;
}

/** Every field any list uses; each list shows its own. */
interface Values {
  name: string;
  active: boolean;
  description?: string;
  for_status?: SubStatusOf;
  request_types?: string[];
  priority_ids?: string[];
  time?: Time;
  parent_id?: string;
  product_code?: string;
  used_with?: "incident" | "other";
  work_type_ids?: string[];
  levels?: Record<string, Time>;
  user_ids?: string[];
}

const coverageOptions = (["24", "8"] as const).map((value) => ({
  value,
  label: m.unit[value],
}));

const byId = <T extends { id: string; name: string }>(rows: readonly T[]) =>
  rows.map((row) => ({ value: row.id, label: row.name }));

const timeOf = (level: { hours: number; coverage: Coverage }): Time => ({
  amount: toAmount(level.hours, level.coverage),
  coverage: level.coverage,
});

function initialValues(
  row: SettingRow | null,
  priorityIds: readonly string[],
): Partial<Values> {
  if (!row) {
    return {
      active: true,
      time: { coverage: "8" },
      used_with: "incident",
      levels: Object.fromEntries(
        priorityIds.map((id) => [id, { coverage: "24" }]),
      ),
    };
  }
  const shared = { name: row.name, active: row.active };
  switch (row.list) {
    case "option":
      return {
        ...shared,
        description: row.data.description ?? "",
        for_status: row.data.forStatus ?? undefined,
      };
    case "job":
      return {
        ...shared,
        time:
          row.data.hours === null
            ? { amount: null, coverage: row.data.coverage }
            : timeOf({
                hours: Number(row.data.hours),
                coverage: row.data.coverage,
              }),
      };
    case "work":
      return {
        ...shared,
        parent_id: row.data.parentId ?? undefined,
        product_code: row.data.productCode ?? "",
      };
    case "symptom":
      return {
        ...shared,
        levels: Object.fromEntries(
          row.data.levels.map((level) => [level.priorityId, timeOf(level)]),
        ),
      };
    case "team":
      return { user_ids: row.data.extraMembers.map((person) => person.id) };
  }
}

const levelsOf = (values: Values, priorityIds: readonly string[]) =>
  priorityIds.map((priority_id) => {
    const { amount, coverage } = values.levels![priority_id];
    return { priority_id, hours: toHours(amount!, coverage), coverage };
  });

/** What the open list sends, and where. */
function save(
  list: SettingList,
  row: SettingRow | null,
  values: Values,
): Promise<ClientResult<unknown>> {
  const send = (method: string, path: string, body: object) =>
    adminApi(`coordination/${path}`, { method, body: JSON.stringify(body) });
  const { name, active } = values;

  if (row?.list === "team") {
    return send("PUT", `teams/${row.key}/members`, {
      user_ids: values.user_ids ?? [],
    });
  }
  if (row?.list === "symptom") {
    return send("PATCH", "symptoms", {
      ids: row.data.ids,
      name,
      active,
      levels: levelsOf(
        values,
        row.data.levels.map((level) => level.priorityId),
      ),
    });
  }

  const upsert = (path: string, changes: object, onlyNew: object = {}) =>
    row
      ? send("PATCH", `${path}/${row.key}`, { name, active, ...changes })
      : send("POST", path, { name, ...changes, ...onlyNew });

  switch (list) {
    case "job_types": {
      const { amount, coverage } = values.time!;
      return upsert(
        "job-types",
        { hours: amount == null ? null : toHours(amount, coverage), coverage },
        {
          request_types: values.request_types,
          priority_ids: values.priority_ids,
        },
      );
    }
    case "work_types":
      return upsert("work-types", {
        parent_id: values.parent_id,
        product_code: values.product_code?.trim() || null,
      });
    case "symptoms":
      return send("POST", "symptoms", {
        name,
        request_type: values.used_with === "incident" ? INCIDENT : null,
        work_type_ids: values.work_type_ids,
        levels: levelsOf(values, values.priority_ids!),
      });
    default:
      return upsert(
        "options",
        {
          ...(list === "sub_status" ? { for_status: values.for_status } : {}),
          ...(list === "cause"
            ? { description: values.description ?? "" }
            : {}),
        },
        { kind: list },
      );
  }
}

/** Backend field → form field, for refusals that belong under one input. */
const FIELD_OF: Readonly<Record<string, keyof Values>> = {
  name: "name",
  active: "active",
  product_code: "product_code",
  for_status: "for_status",
};

function TimeFields({
  name,
  label,
  optional = false,
}: {
  readonly name: (string | number)[];
  readonly label: string;
  readonly optional?: boolean;
}) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <Form.Item
        name={[...name, "amount"]}
        label={label}
        required={!optional}
        dependencies={[[...name, "coverage"]]}
        rules={[
          ({ getFieldValue }) => ({
            validator(_, value: number | null | undefined) {
              if (value == null && optional) return Promise.resolve();
              if (value == null || value <= 0) {
                return Promise.reject(new Error(d.requireNumber));
              }
              const coverage = getFieldValue([...name, "coverage"]) as Coverage;
              if (toHours(value, coverage) > MAX_HOURS) {
                return Promise.reject(
                  new Error(
                    d.tooLong(
                      Math.floor(toAmount(MAX_HOURS, coverage)),
                      m.duration[coverage],
                    ),
                  ),
                );
              }
              return Promise.resolve();
            },
          }),
        ]}
      >
        <InputNumber
          className="w-full!"
          precision={2}
          controls={false}
          inputMode="decimal"
          // antd pads to `precision`; 4 hours should read as 4, not 4.00
          formatter={(value, { userTyping, input }) =>
            userTyping ? input : value === undefined || value === "" ? "" : String(Number(value))
          }
          placeholder={optional ? d.noTimeHint : undefined}
        />
      </Form.Item>
      <Form.Item name={[...name, "coverage"]} label={d.unit}>
        <Select options={coverageOptions} />
      </Form.Item>
    </div>
  );
}

/**
 * Add or edit one row. Mounted per opening (the caller gives it a `key`), so
 * what was typed for one row never shows up on the next.
 */
export function SettingDialog({
  list,
  row,
  settings,
  people,
  onClose,
  onSaved,
}: {
  readonly list: SettingList;
  /** `null` = adding. */
  readonly row: SettingRow | null;
  readonly settings: CoordinationSettings;
  /** `null` when the directory could not be read. */
  readonly people: readonly PersonChoice[] | null;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}) {
  const { message } = App.useApp();
  const [form] = Form.useForm<Values>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pickedPriorities = Form.useWatch("priority_ids", form) ?? [];

  const team = row?.list === "team" ? row.data : null;
  const symptom = row?.list === "symptom" ? row.data : null;
  const priorities = settings.options.priority;
  const inUse = <T extends { active: boolean }>(rows: readonly T[]) =>
    rows.filter((each) => each.active);
  const priorityName = (id: string) =>
    priorities.find((each) => each.id === id)?.name ?? id;

  async function submit(values: Values) {
    setBusy(true);
    setError(null);
    const result = await save(list, row, values);
    setBusy(false);
    if (result.ok) {
      message.success(team ? d.teamSaved : d.saved);
      onSaved();
      return;
    }
    const field = FIELD_OF[result.details?.[0]?.field ?? ""];
    if (field && form.getFieldInstance(field)) {
      form.setFields([{ name: field, errors: [result.message] }]);
      form.focusField(field);
    } else {
      setError(result.message);
    }
  }

  const timedPriorities = symptom
    ? symptom.levels.map((level: SymptomLevel) => level.priorityId)
    : list === "symptoms"
      ? pickedPriorities
      : [];

  return (
    <Modal
      open
      title={
        team
          ? d.team(team.name)
          : row
            ? d.edit(m.lists[list])
            : d.add(m.lists[list])
      }
      okText={d.save}
      cancelText={d.cancel}
      confirmLoading={busy}
      okButtonProps={{ disabled: Boolean(team) && !people }}
      onOk={() => form.submit()}
      onCancel={busy ? undefined : onClose}
      {...STAYS_OPEN}
    >
      <Form
        form={form}
        layout="vertical"
        requiredMark
        initialValues={initialValues(
          row,
          priorities.map((each) => each.id),
        )}
        onFinish={(values) => void submit(values)}
      >
        {error && <Alert className="mb-4!" type="error" showIcon title={error} />}

        {team ? (
          <>
            {(team.head || team.members.length > 0) && (
              <Form.Item label={d.headAndMembers}>
                <Text>
                  {[
                    ...new Set(
                      [team.head, ...team.members].flatMap((person) =>
                        person ? [person.displayName] : [],
                      ),
                    ),
                  ].join(", ")}
                </Text>
              </Form.Item>
            )}
            {people ? (
              <Form.Item
                name="user_ids"
                label={d.pickMembers}
                extra={d.membersHint}
              >
                <SearchSelect
                  mode="multiple"
                  placeholder={d.searchPeople}
                  options={teamChoices(team, people)}
                />
              </Form.Item>
            ) : (
              <Alert type="warning" showIcon title={d.noPeople} />
            )}
          </>
        ) : (
          <Form.Item
            name="name"
            label={m.columns.name}
            rules={[{ required: true, whitespace: true, message: d.requireName }]}
          >
            <Input autoFocus maxLength={list === "symptoms" ? 500 : 255} />
          </Form.Item>
        )}

        {list === "job_types" && (
          <>
            {!row && (
              <>
                <Form.Item
                  name="request_types"
                  label={m.columns.requestType}
                  rules={[{ required: true, message: d.requirePick }]}
                >
                  <SearchSelect
                    mode="multiple"
                    options={REQUEST_TYPES.map((value) => ({
                      value,
                      label: value,
                    }))}
                  />
                </Form.Item>
                <Form.Item
                  name="priority_ids"
                  label={m.columns.priority}
                  rules={[{ required: true, message: d.requirePriority }]}
                >
                  <SearchSelect mode="multiple" options={byId(inUse(priorities))} />
                </Form.Item>
              </>
            )}
            <TimeFields name={["time"]} label={d.time} optional />
          </>
        )}

        {list === "work_types" && (
          <>
            <Form.Item
              name="parent_id"
              label={m.columns.category}
              rules={[{ required: true, message: d.requirePick }]}
            >
              <SearchSelect
                options={settings.workTypes
                  .filter((each) => each.level < PRODUCT_LEVEL)
                  .map((each) => ({
                    value: each.id,
                    label: categoryPath(each.id, settings.workTypes),
                  }))
                  .sort((a, b) => a.label.localeCompare(b.label, "th"))}
              />
            </Form.Item>
            <Form.Item name="product_code" label={d.productCode}>
              <Input maxLength={50} placeholder={d.optional} />
            </Form.Item>
          </>
        )}

        {list === "sub_status" && (
          <Form.Item
            name="for_status"
            label={m.columns.forStatus}
            rules={[{ required: true, message: d.requirePick }]}
          >
            <Select
              options={Object.entries(m.statusOf).map(([value, label]) => ({
                value,
                label,
              }))}
            />
          </Form.Item>
        )}

        {list === "cause" && (
          <Form.Item name="description" label={m.columns.description}>
            <Input maxLength={500} />
          </Form.Item>
        )}

        {list === "symptoms" &&
          (symptom ? (
            <>
              <Form.Item label={d.usedWith}>
                <Text>
                  {symptom.requestType === INCIDENT
                    ? d.incident
                    : (symptom.requestType ?? d.notIncident)}
                </Text>
              </Form.Item>
              <Form.Item label={m.columns.products}>
                <Text>
                  {settings.workTypes
                    .filter((each) => symptom.workTypeIds.includes(each.id))
                    .map((each) => each.name)
                    .join(", ")}
                </Text>
              </Form.Item>
            </>
          ) : (
            <>
              <Form.Item name="used_with" label={d.usedWith}>
                <Select
                  options={[
                    { value: "incident", label: d.incident },
                    { value: "other", label: d.notIncident },
                  ]}
                />
              </Form.Item>
              <Form.Item
                name="work_type_ids"
                label={m.columns.products}
                rules={[{ required: true, message: d.requirePick }]}
              >
                <SearchSelect
                  mode="multiple"
                  options={byId(
                    inUse(settings.workTypes).filter(
                      (each) => each.level === PRODUCT_LEVEL,
                    ),
                  )}
                />
              </Form.Item>
              <Form.Item
                name="priority_ids"
                label={m.columns.priority}
                rules={[{ required: true, message: d.requirePriority }]}
              >
                <SearchSelect mode="multiple" options={byId(inUse(priorities))} />
              </Form.Item>
            </>
          ))}
        {timedPriorities.map((id) => (
          <TimeFields
            key={id}
            name={["levels", id]}
            label={`${d.time} ${priorityName(id)}`}
          />
        ))}

        {row && !team && (
          <Form.Item name="active" valuePropName="checked" extra={d.activeHint}>
            <Checkbox>{m.active}</Checkbox>
          </Form.Item>
        )}
      </Form>
    </Modal>
  );
}

/**
 * Everyone but the team's own members. Extra members already saved stay in the
 * choices even if the directory page left them out, or they would show as ids.
 */
function teamChoices(
  team: Extract<SettingRow, { list: "team" }>["data"],
  people: readonly PersonChoice[],
) {
  const own = new Set(team.members.map((person) => person.id));
  const listed = new Set(people.map((person) => person.id));
  return [
    ...people.filter((person) => !own.has(person.id)),
    ...team.extraMembers
      .filter((person) => !listed.has(person.id))
      .map((person) => ({ id: person.id, name: person.displayName, unit: null })),
  ].map((person) => ({
    value: person.id,
    label: person.unit ? `${person.name} · ${person.unit}` : person.name,
  }));
}
