"use client";

import type { KeyboardEvent } from "react";
import { AutoComplete, DatePicker, Form, Input, InputNumber } from "antd";
import Text from "antd/es/typography/Text";
import { SearchSelect } from "@/components/ui/search-select";
import type {
  AssetChoice,
  CallLogDetail,
  CoordinationOptions,
  ContractChoice,
  ContactRecord,
  CustomerContext,
} from "@/lib/api/call-logs/types";
import { messages } from "@/lib/messages";
import { isRegistered, type PickedCustomer } from "./record-values";
import { assetLine, contractLine, locationUse } from "./format";

const m = messages.callLogs;
const f = m.fields;

export const DATE_TIME = {
  className: "w-full",
  format: "DD/MM/YYYY HH:mm",
  showTime: { format: "HH:mm", minuteStep: 5 },
  // The picked time counts at once; an extra OK button is easy to miss.
  needConfirm: false,
  // Enter takes the date typed; without this it would also save the whole form.
  onKeyDown: (event: KeyboardEvent) => {
    if (event.key === "Enter") event.preventDefault();
  },
} as const;

/** The list, with what the record already holds if the list no longer offers it. */
function withCurrent<T extends { id: string }>(
  choices: readonly T[],
  current: T | null | undefined,
): T[] {
  return current && !choices.some((each) => each.id === current.id)
    ? [...choices, current]
    : [...choices];
}

/** A person as three fields; picking a known contact fills all three. */
export function PersonFields({
  prefix,
  label,
  customer,
  placeholder,
}: {
  readonly prefix: "contact" | "caller";
  readonly label: string;
  readonly customer: PickedCustomer | null;
  readonly placeholder?: string;
}) {
  const form = Form.useFormInstance();
  const contacts = isRegistered(customer) ? customer.contacts : [];
  return (
    <>
      <Form.Item
        className="md:col-span-2"
        name={`${prefix}_name`}
        label={label}
      >
        <AutoComplete
          placeholder={placeholder}
          maxLength={255}
          showSearch={{
            filterOption: (text, option) =>
              String(option?.value ?? "")
                .toLowerCase()
                .includes(text.trim().toLowerCase()),
          }}
          options={contacts.map((contact) => ({
            key: contact.id,
            value: contact.name,
            // One line: the field itself grows to the height of the picked label.
            label: [contact.name, contact.phone, contact.email]
              .filter(Boolean)
              .join(" · "),
          }))}
          onSelect={(_, option) => {
            const contact = contacts.find((each) => each.id === option.key);
            form.setFieldsValue({
              [`${prefix}_phone`]: contact?.phone ?? "",
              [`${prefix}_email`]: contact?.email ?? "",
            });
          }}
        />
      </Form.Item>
      <Form.Item
        className="md:col-span-2"
        name={`${prefix}_phone`}
        label={f.phone}
      >
        <Input type="tel" maxLength={50} />
      </Form.Item>
      <Form.Item
        className="md:col-span-2"
        name={`${prefix}_email`}
        label={f.email}
      >
        {/* Not type="email": folded away, the browser would block saving without a word. */}
        <Input inputMode="email" maxLength={255} />
      </Form.Item>
    </>
  );
}

export function TypeField({
  options,
  current,
  span,
}: {
  readonly options: CoordinationOptions;
  readonly current?: CallLogDetail["type"];
  readonly span: string;
}) {
  return (
    <Form.Item
      className={span}
      name="type_id"
      label={f.type}
      rules={[{ required: true, message: m.form.requireType }]}
    >
      <SearchSelect
        placeholder={m.form.pickType}
        options={withCurrent(options.types, current).map((each) => ({
          value: each.id,
          label: each.name,
        }))}
      />
    </Form.Item>
  );
}

export function ChannelField({
  options,
  current,
  span = "md:col-span-2",
}: {
  readonly options: CoordinationOptions;
  readonly span?: string;
  readonly current?: CallLogDetail["channel"];
}) {
  return (
    <Form.Item className={span} name="channel_id" label={f.channel}>
      <SearchSelect
        allowClear
        placeholder={m.form.pick}
        options={withCurrent(options.channels, current).map((each) => ({
          value: each.id,
          label: each.name,
        }))}
      />
    </Form.Item>
  );
}

export function ContactedAtField() {
  return (
    <Form.Item
      className="md:col-span-2"
      name="contacted_at"
      label={f.contactedAt}
      rules={[{ required: true, message: m.form.requireContactedAt }]}
    >
      <DatePicker {...DATE_TIME} allowClear={false} />
    </Form.Item>
  );
}

export function SubjectFields() {
  return (
    <>
      <Form.Item
        className="md:col-span-6"
        name="subject"
        label={f.subject}
        rules={[
          { required: true, whitespace: true, message: m.form.requireSubject },
        ]}
      >
        <Input maxLength={255} />
      </Form.Item>
      <Form.Item className="md:col-span-6" name="detail" label={f.detail}>
        <Input.TextArea
          autoSize={{ minRows: 3, maxRows: 12 }}
          maxLength={5000}
        />
      </Form.Item>
    </>
  );
}

export function AppointmentField({ span }: { readonly span: string }) {
  return (
    <Form.Item className={span} name="appointment_at" label={f.appointmentAt}>
      <DatePicker {...DATE_TIME} />
    </Form.Item>
  );
}

export const workTypeLabel = (each: { name: string; path: string }) =>
  each.path ? `${each.name} · ${each.path}` : each.name;

export function WorkTypeField({
  options,
  current,
  span,
}: {
  readonly options: CoordinationOptions;
  readonly current?: CallLogDetail["workType"];
  readonly span: string;
}) {
  const choices = withCurrent(
    options.workTypes,
    current ? { ...current, path: "" } : null,
  );
  return (
    <Form.Item className={span} name="work_type_id" label={f.workType}>
      <SearchSelect
        allowClear
        placeholder={m.form.pickWorkType}
        options={choices.map((each) => ({
          value: each.id,
          label: workTypeLabel(each),
        }))}
      />
    </Form.Item>
  );
}

/** Place and distance: a pick for a registered customer, typed for the rest. */
export function LocationFields({
  customer,
  current,
}: {
  readonly customer: PickedCustomer | null;
  readonly current?: ContactRecord;
}) {
  const registered = isRegistered(customer) ? customer : null;
  const locations = registered
    ? withCurrent(
        registered.locations,
        current?.locationId &&
          current.location &&
          current.customer?.id === registered.id
          ? { id: current.locationId, ...current.location }
          : null,
      )
    : [];
  return (
    <>
      {registered ? (
        <Form.Item
          key="picked"
          className="md:col-span-4"
          name="location_id"
          label={f.location}
        >
          <SearchSelect
            allowClear
            disabled={!locations.length}
            placeholder={locations.length ? m.form.pick : m.form.noLocations}
            options={locations.map((location) => {
              const use = locationUse(location);
              return {
                value: location.id,
                label: use ? `${location.text} (${use})` : location.text,
              };
            })}
          />
        </Form.Item>
      ) : (
        <Form.Item
          key="typed"
          className="md:col-span-4"
          name="location_text"
          label={f.location}
        >
          <Input maxLength={500} />
        </Form.Item>
      )}
      <Form.Item className="md:col-span-2" name="distance" label={f.distance}>
        <InputNumber
          className="w-full!"
          controls={false}
          inputMode="decimal"
          min={0}
          max={99999}
        />
      </Form.Item>
    </>
  );
}

/** The customer's asset and contract; what was picked is described underneath. */
export function CustomerRefFields({
  customer,
  current,
}: {
  readonly customer: PickedCustomer | null;
  readonly current?: ContactRecord;
}) {
  const registered = isRegistered(customer) ? customer : null;
  const same = current?.customer?.id === registered?.id ? current : undefined;
  return (
    <>
      <RefField
        name="asset_id"
        label={f.asset}
        customer={registered}
        empty={m.form.noAssets}
        choices={withCurrent(registered?.assets ?? [], same?.asset)}
        hiddenId={same?.asset ? null : same?.assetId}
        labelOf={(asset: AssetChoice) =>
          [asset.name, asset.serialNo && m.asset.serialNo(asset.serialNo)]
            .filter(Boolean)
            .join(", ")
        }
        lineOf={assetLine}
      />
      <RefField
        name="contract_id"
        label={f.contract}
        customer={registered}
        empty={m.form.noContracts}
        choices={withCurrent(registered?.contracts ?? [], same?.contract)}
        hiddenId={same?.contract ? null : same?.contractId}
        labelOf={(contract: ContractChoice) =>
          `${contract.contractNo} ${contract.title}`
        }
        lineOf={contractLine}
      />
    </>
  );
}

function RefField<T extends { id: string }>({
  name,
  label,
  customer,
  empty,
  choices,
  hiddenId,
  labelOf,
  lineOf,
}: {
  readonly name: "asset_id" | "contract_id";
  readonly label: string;
  readonly customer: CustomerContext | null;
  readonly empty: string;
  readonly choices: readonly T[];
  /** On the record, but not for this viewer to see: kept, and said so. */
  readonly hiddenId?: string | null;
  readonly labelOf: (choice: T) => string;
  readonly lineOf: (choice: T) => string;
}) {
  const picked = Form.useWatch<string | undefined>(name);
  const choice = choices.find((each) => each.id === picked);
  const options = [
    ...choices.map((each) => ({ value: each.id, label: labelOf(each) })),
    ...(hiddenId ? [{ value: hiddenId, label: m.hiddenRef }] : []),
  ];
  return (
    <Form.Item
      className="md:col-span-3"
      name={name}
      label={label}
      extra={choice && <Text type="secondary">{lineOf(choice)}</Text>}
    >
      <SearchSelect
        allowClear
        disabled={!options.length}
        placeholder={
          !customer
            ? m.form.customerFirst
            : options.length
              ? m.form.pick
              : empty
        }
        options={options}
      />
    </Form.Item>
  );
}
