/** `/call-logs`, `/coordination` — core-service, `calllog.read` / `calllog.manage`. */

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
}

export interface CallLogList {
  data: CallLogListItem[];
  page: number;
  page_size: number;
  total: number;
  counts: { mine: number; all: number };
}

export interface NamedOption {
  id: string;
  name: string;
}

export interface CallLogFormOptions {
  types: (NamedOption & { requiresResult: boolean })[];
  channels: NamedOption[];
  workTypes: (NamedOption & { path: string })[];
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
}

export interface CallLogFile {
  id: string;
  fileName: string;
  fileNo: string | null;
  sizeBytes: number;
  uploadedAt: string;
  canRemove: boolean;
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
    /** Without `from` and `to` the value itself is not recorded. */
    changes?: { field: string; from?: string | null; to?: string | null }[];
  } | null;
}

export interface CallLogDetail {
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
  owner: {
    id: string;
    displayName: string;
    phone: string | null;
    email: string | null;
  } | null;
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
  files: CallLogFile[];
  comments: {
    id: string;
    author: string | null;
    body: string;
    createdAt: string;
  }[];
  events: CallLogEvent[];
  canManage: boolean;
  canComment: boolean;
}
