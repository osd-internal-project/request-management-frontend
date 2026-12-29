import dayjs, { type Dayjs } from "dayjs";
import type {
  CallLogDetail,
  CustomerContext,
} from "@/lib/api/call-logs/types";

/** A customer from the register, or a name typed for one who is not in it. */
export type PickedCustomer = CustomerContext | { unlisted: string };

export const isRegistered = (
  customer: PickedCustomer | null,
): customer is CustomerContext => customer !== null && "id" in customer;

/** Everything the record form and the edit dialog share. */
export interface CallLogValues {
  type_id?: string;
  channel_id?: string;
  contacted_at?: Dayjs | null;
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
  work_type_id?: string;
  appointment_at?: Dayjs | null;
}

export function valuesOf(callLog: CallLogDetail): CallLogValues {
  const { contact, caller } = callLog;
  return {
    type_id: callLog.type.id,
    channel_id: callLog.channel?.id,
    contacted_at: dayjs(callLog.contactedAt),
    subject: callLog.subject,
    detail: callLog.detail ?? "",
    contact_name: contact.name ?? "",
    contact_phone: contact.phone ?? "",
    contact_email: contact.email ?? "",
    caller_name: caller?.name ?? "",
    caller_phone: caller?.phone ?? "",
    caller_email: caller?.email ?? "",
    location_id: callLog.locationId ?? undefined,
    location_text: callLog.customer ? "" : (callLog.location?.text ?? ""),
    distance: callLog.distance,
    asset_id: callLog.assetId ?? undefined,
    contract_id: callLog.contractId ?? undefined,
    work_type_id: callLog.workType?.id,
    appointment_at: callLog.appointmentAt ? dayjs(callLog.appointmentAt) : null,
  };
}

/**
 * What the record itself says about its customer, for an editor who can no
 * longer open that customer: the choices already made stay on the form.
 */
export function customerOf(callLog: CallLogDetail): PickedCustomer | null {
  const { customer, unlistedCustomerName } = callLog;
  if (!customer)
    return unlistedCustomerName ? { unlisted: unlistedCustomerName } : null;
  return {
    ...customer,
    saleName: callLog.saleName,
    contacts: [],
    locations: [],
    contracts: [],
    assets: [],
    recentCallLogs: [],
  };
}

/** The request body. Every field is sent: one left out would be read as empty. */
export function bodyOf(
  values: CallLogValues,
  customer: PickedCustomer | null,
): object {
  const registered = isRegistered(customer) ? customer : null;
  const name = values.contact_name?.trim();
  return {
    type_id: values.type_id,
    channel_id: values.channel_id ?? null,
    contacted_at: values.contacted_at?.toISOString(),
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
    work_type_id: values.work_type_id ?? null,
    appointment_at: values.appointment_at?.toISOString() ?? null,
  };
}
