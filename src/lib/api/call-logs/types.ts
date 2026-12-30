/** `/call-logs`, `/coordination` — core-service, `calllog.read` / `calllog.manage`. */
import type { TicketReport, TicketSla, TicketStatus } from "../tickets/types";

export type CallLogStatus = "new" | "closed" | "cancelled";

export interface CallLogListItem {
  id: string;
  callLogNo: string;
  status: CallLogStatus;
  subject: string;
  contactedAt: string;
  followUpAt: string | null;
  contactName: string | null;
  contactPhone: string | null;
  customerId: string | null;
  customerName: string | null;
  branchName: string | null;
  typeName: string;
  channelName: string | null;
  ownerName: string | null;
  /** `id` is null when the viewer may not open that Ticket. */
  ticket: { id: string | null; ticketNo: string; status: TicketStatus } | null;
}

export interface CallLogList {
  data: CallLogListItem[];
  page: number;
  page_size: number;
  total: number;
  counts: { mine: number; all: number };
  /** The customer asked for with `customer_id`, when this person may see them. */
  customerName: string | null;
}

export interface NamedOption {
  id: string;
  name: string;
}

export type RequestType =
  "Service" | "Incident" | "Preventive Maintenance" | "Internal Job";

/** One row per product and priority: a symptom with two levels comes twice. */
export interface SymptomOption extends NamedOption {
  workTypeId: string;
  /** `null` = any request type but Incident. */
  requestType: RequestType | null;
  priorityId: string;
  hours: number;
  coverage: "24" | "8";
}

/** `GET /coordination/form-options` — what the Call log and Ticket forms offer. */
export interface CoordinationOptions {
  types: (NamedOption & { requiresResult: boolean })[];
  channels: NamedOption[];
  workTypes: (NamedOption & { path: string })[];
  priorities: NamedOption[];
  causes: NamedOption[];
  solutionTypes: NamedOption[];
  workLogTypes: (NamedOption & { requiresNote: boolean })[];
  subStatuses: (NamedOption & { forStatus: TicketStatus | null })[];
  jobTypes: (NamedOption & {
    requestTypes: RequestType[];
    priorityIds: string[];
  })[];
  symptoms: SymptomOption[];
  /** What the company's notification rules say will be sent. */
  notices: {
    /** Before the follow-up date; `null` = switched off. */
    followUpMinutes: number | null;
    /** The opener hears that the work is done. */
    finished: boolean;
  };
}

export interface PersonDetails {
  name: string | null;
  phone: string | null;
  email: string | null;
}

export interface LocationChoice {
  id: string;
  text: string;
  isBilling: boolean;
  isSite: boolean;
}

export interface ContractChoice {
  id: string;
  contractNo: string;
  title: string;
  kind: string;
  startOn: string | null;
  status: string;
}

export interface AssetChoice {
  id: string;
  name: string;
  model: string | null;
  productCode: string | null;
  serialNo: string | null;
  /** The last day its warranty or service contract covers; `null` = not covered today. */
  coveredUntil: string | null;
}

/** `GET /coordination/customers/:id`. Lists the viewer may not read come empty. */
export interface CustomerContext {
  id: string;
  code: string;
  name: string;
  /** Left out for a viewer without `crm.customer.sensitive.read`. */
  taxId?: string | null;
  branchCode: string;
  branchName: string | null;
  groups: string[];
  saleName: string | null;
  contacts: (PersonDetails & { id: string; name: string })[];
  locations: LocationChoice[];
  contracts: ContractChoice[];
  assets: AssetChoice[];
  recentCallLogs: {
    id: string;
    subject: string;
    contactedAt: string;
    typeName: string;
  }[];
  /** `null` for a viewer without `ticket.read`. */
  openTickets: {
    total: number;
    items: {
      id: string;
      ticketNo: string;
      subject: string;
      status: TicketStatus;
      assigneeName: string | null;
      sla: TicketSla | null;
    }[];
  } | null;
}

export interface RecordFile {
  id: string;
  fileName: string;
  fileNo: string | null;
  sizeBytes: number;
  uploadedAt: string;
  canRemove: boolean;
}

export interface RecordComment {
  id: string;
  author: string | null;
  body: string;
  createdAt: string;
}

/** Without `from` and `to` the value itself is not recorded. */
export interface RecordChange {
  field: string;
  from?: string | null;
  to?: string | null;
}

export interface StaffContact {
  id: string;
  displayName: string;
  phone: string | null;
  email: string | null;
}

/** Who the record is about, kept the same way on a Call log and on a Ticket. */
export interface ContactRecord {
  customer: {
    id: string;
    code: string;
    name: string;
    branchCode: string;
    branchName: string | null;
    groups: string[];
  } | null;
  unlistedCustomerName: string | null;
  saleName: string | null;
  contactId: string | null;
  contact: PersonDetails;
  /** `null` = the contact themselves. */
  caller: PersonDetails | null;
  locationId: string | null;
  location: Omit<LocationChoice, "id"> | null;
  distance: number | null;
  /** An id beside a `null` means the viewer may not see it. */
  contractId: string | null;
  contract: ContractChoice | null;
  assetId: string | null;
  asset: AssetChoice | null;
}

export interface CallLogEvent {
  id: string;
  type: string;
  actor: string | null;
  createdAt: string;
  data: {
    at?: string;
    note?: string;
    result?: string | null;
    reason?: string;
    names?: string[];
    ticketNo?: string;
    changes?: RecordChange[];
  } | null;
}

/** The Ticket a Call log was handed on as. */
export type LinkedTicket =
  | { id: null; ticketNo: string; status: TicketStatus }
  | {
      id: string;
      ticketNo: string;
      status: TicketStatus;
      assigneeName: string | null;
      teamName: string | null;
      report: TicketReport;
      files: {
        id: string;
        purpose: "result" | "closing";
        fileName: string;
        fileNo: string | null;
      }[];
    };

export interface CallLogDetail extends ContactRecord {
  id: string;
  callLogNo: string;
  status: CallLogStatus;
  subject: string;
  detail: string | null;
  type: NamedOption & { requiresResult: boolean };
  channel: NamedOption | null;
  workType: NamedOption | null;
  contactedAt: string;
  appointmentAt: string | null;
  followUpAt: string | null;
  closedAt: string | null;
  result: string | null;
  cancelReason: string | null;
  owner: StaffContact | null;
  ticket: LinkedTicket | null;
  files: RecordFile[];
  comments: RecordComment[];
  events: CallLogEvent[];
  canManage: boolean;
  canComment: boolean;
}
