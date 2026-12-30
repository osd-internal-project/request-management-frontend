import dayjs, { type Dayjs } from "dayjs";
import type {
  CallLogDetail,
  ContactRecord,
  CustomerContext,
  NamedOption,
} from "@/lib/api/call-logs/types";

/** A customer from the register, or a name typed for one who is not in it. */
export type PickedCustomer = CustomerContext | { unlisted: string };

export const isRegistered = (
  customer: PickedCustomer | null,
): customer is CustomerContext => customer !== null && "id" in customer;

/** The fields a Call log and a Ticket share. */
export interface ContactValues {
  channel_id?: string;
  subject?: string;
  detail?: string;
  contact_name?: string;
  contact_phone?: string;
  contact_email?: string;
  caller_name?: string;
  caller_phone?: string;
  caller_email?: string;
  location_id?: string;
  location_text?: string;
  distance?: number | null;
  asset_id?: string;
  contract_id?: string;
  appointment_at?: Dayjs | null;
}

export interface CallLogValues extends ContactValues {
  type_id?: string;
  contacted_at?: Dayjs | null;
  work_type_id?: string;
}

/** What a saved record puts on the shared fields. */
export function contactValuesOf(
  record: ContactRecord & {
    channel: NamedOption | null;
    subject: string;
    detail: string | null;
    appointmentAt: string | null;
  },
): ContactValues {
  const { contact, caller } = record;
  return {
    channel_id: record.channel?.id,
    subject: record.subject,
    detail: record.detail ?? "",
    contact_name: contact.name ?? "",
    contact_phone: contact.phone ?? "",
    contact_email: contact.email ?? "",
    caller_name: caller?.name ?? "",
    caller_phone: caller?.phone ?? "",
    caller_email: caller?.email ?? "",
    location_id: record.locationId ?? undefined,
    location_text: record.customer ? "" : (record.location?.text ?? ""),
    distance: record.distance,
    asset_id: record.assetId ?? undefined,
    contract_id: record.contractId ?? undefined,
    appointment_at: record.appointmentAt ? dayjs(record.appointmentAt) : null,
  };
}

export const callLogValuesOf = (callLog: CallLogDetail): CallLogValues => ({
  ...contactValuesOf(callLog),
  type_id: callLog.type.id,
  contacted_at: dayjs(callLog.contactedAt),
  work_type_id: callLog.workType?.id,
});

/**
 * What the record itself says about its customer, for an editor who can no
 * longer open that customer: the choices already made stay on the form.
 */
export function customerOf(record: ContactRecord): PickedCustomer | null {
  const { customer, unlistedCustomerName } = record;
  if (!customer)
    return unlistedCustomerName ? { unlisted: unlistedCustomerName } : null;
  return {
    ...customer,
    saleName: record.saleName,
    contacts: [],
    locations: [],
    contracts: [],
    assets: [],
    recentCallLogs: [],
    openTickets: null,
  };
}

/** The request body. Every field is sent: one left out would be read as empty. */
export function contactBodyOf(
  values: ContactValues,
  customer: PickedCustomer | null,
): object {
  const registered = isRegistered(customer) ? customer : null;
  const name = values.contact_name?.trim();
  return {
    channel_id: values.channel_id ?? null,
    subject: values.subject,
    detail: values.detail,
    customer_id: registered?.id ?? null,
    unlisted_customer_name:
      customer && !registered && "unlisted" in customer
        ? customer.unlisted
        : null,
    contact_id:
      registered?.contacts.find((contact) => contact.name === name)?.id ?? null,
    contact_name: values.contact_name,
    contact_phone: values.contact_phone,
    contact_email: values.contact_email,
    caller_name: values.caller_name,
    caller_phone: values.caller_phone,
    caller_email: values.caller_email,
    location_id: registered ? (values.location_id ?? null) : null,
    location_text: registered ? null : values.location_text,
    distance: values.distance ?? null,
    asset_id: registered ? (values.asset_id ?? null) : null,
    contract_id: registered ? (values.contract_id ?? null) : null,
    appointment_at: values.appointment_at?.toISOString() ?? null,
  };
}

export const callLogBodyOf = (
  values: CallLogValues,
  customer: PickedCustomer | null,
): object => ({
  ...contactBodyOf(values, customer),
  type_id: values.type_id,
  contacted_at: values.contacted_at?.toISOString(),
  work_type_id: values.work_type_id ?? null,
});

/**
 * What changes on the form once a customer is picked. From one registered
 * customer to another nothing of the first stays; but a name and number typed
 * before the customer was found are whoever is on the phone, and are kept.
 */
export function afterPick(
  before: PickedCustomer | null,
  next: PickedCustomer | null,
  typed: ContactValues,
): ContactValues {
  const previous = isRegistered(before) ? before.id : null;
  if (!isRegistered(next))
    return previous
      ? { location_id: undefined, asset_id: undefined, contract_id: undefined }
      : {};
  if (previous === next.id) return {};
  const defaults = customerDefaults(next);
  if (previous) return defaults;
  const kept = PERSON_FIELDS.filter((prefix) =>
    PERSON_PARTS.some((part) => typed[`${prefix}_${part}`]?.trim()),
  ).flatMap((prefix) =>
    PERSON_PARTS.map((part) => {
      const field = `${prefix}_${part}` as const;
      return [field, typed[field]];
    }),
  );
  return { ...defaults, ...(Object.fromEntries(kept) as ContactValues) };
}

const PERSON_FIELDS = ["contact", "caller"] as const;
const PERSON_PARTS = ["name", "phone", "email"] as const;

/** The first contact and place of a customer. */
function customerDefaults(customer: CustomerContext): ContactValues {
  const [contact] = customer.contacts;
  return {
    contact_name: contact?.name ?? "",
    contact_phone: contact?.phone ?? "",
    contact_email: contact?.email ?? "",
    caller_name: "",
    caller_phone: "",
    caller_email: "",
    location_id: customer.locations[0]?.id,
    asset_id: undefined,
    contract_id: undefined,
  };
}
