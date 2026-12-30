/** `/tickets` — core-service. What each viewer may do comes with the record, in `actions`. */
import type {
  CallLogListItem,
  ContactRecord,
  NamedOption,
  RecordChange,
  RecordComment,
  RecordFile,
  RequestType,
  StaffContact,
} from "../call-logs/types";

export type TicketStatus =
  | "new"
  | "returned"
  | "in_progress"
  | "on_hold"
  | "finished"
  | "completed"
  | "cancelled";

export type TicketAction =
  | "receive"
  | "hold"
  | "resume"
  | "finish"
  | "complete"
  | "reopen"
  | "assign"
  | "return"
  | "resubmit"
  | "cancel"
  | "edit"
  | "attach"
  | "report";

/** Read against the server's clock and the company's working calendar. */
export interface TicketSla {
  state: "running" | "paused" | "stopped";
  hours: number;
  coverage: "24" | "8";
  startAt: string;
  dueAt: string;
  /** Working time left; negative once it is over. */
  leftMs: number;
  /** The appointment has not come yet. */
  waiting: boolean;
  near: boolean;
  late: boolean;
  result: "met" | "late" | null;
}

export type TicketTab = "mine" | "team" | "opened" | "all";

export interface TicketListItem {
  id: string;
  ticketNo: string;
  status: TicketStatus;
  subStatusName: string | null;
  subject: string;
  customerName: string | null;
  branchName: string | null;
  location: string | null;
  jobTypeName: string;
  workTypeName: string;
  assigneeName: string | null;
  teamName: string | null;
  createdAt: string;
  appointmentAt: string | null;
  /** `null` = this kind of work has no time set. */
  sla: TicketSla | null;
}

export interface TicketList {
  data: TicketListItem[];
  page: number;
  page_size: number;
  total: number;
  counts: Record<TicketTab, number>;
  /** The customer asked for with `customer_id`, when this person may see them. */
  customerName: string | null;
}

/** `GET /coordination/assignees` — people with `ticket.work`, and every team. */
export interface TicketAssignees {
  people: (NamedOption & { teamName: string | null })[];
  teams: (NamedOption & { empty: boolean })[];
}

export interface TicketReport {
  cause: NamedOption | null;
  problem: string | null;
  solutionType: NamedOption | null;
  solution: string | null;
  result: string | null;
  workHours: number | null;
  summary: string | null;
}

export interface TicketWorkLog {
  id: string;
  type: NamedOption;
  startedAt: string;
  endedAt: string;
  minutes: number;
  note: string | null;
  userName: string | null;
  files: RecordFile[];
  canEdit: boolean;
}

export interface TicketEvent {
  id: string;
  type: string;
  actor: string | null;
  fromStatus: TicketStatus | null;
  toStatus: TicketStatus | null;
  createdAt: string;
  data: {
    /** The person or team it was sent to. */
    to?: string;
    callLogNo?: string;
    subStatus?: string;
    reason?: string;
    note?: string;
    name?: string;
    minutes?: number;
    names?: string[];
    /** Sent by the system on time (`type` "reminded"): which rule, to `names` and `more` others. */
    code?: string;
    percent?: number;
    more?: number;
    /** What the round before this one held. */
    previous?: {
      name?: string;
      receivedAt?: string;
      finishedAt?: string;
      workHours?: number;
    };
    changes?: RecordChange[];
  } | null;
}

export interface TicketDetail extends ContactRecord {
  id: string;
  ticketNo: string;
  status: TicketStatus;
  subStatus: NamedOption | null;
  subject: string;
  detail: string | null;
  requestType: RequestType;
  jobType: NamedOption;
  workType: NamedOption;
  symptom: NamedOption | null;
  priority: NamedOption;
  channel: NamedOption | null;
  requestedAt: string;
  appointmentAt: string | null;
  onsiteContact: string | null;
  createdAt: string;
  receivedAt: string | null;
  finishedAt: string | null;
  completedAt: string | null;
  sla: TicketSla | null;
  /** `id` is null when the viewer may not open it. */
  callLog: { id: string | null; callLogNo: string } | null;
  refTicket: { id: string | null; ticketNo: string } | null;
  refTicketId: string | null;
  opener: StaffContact | null;
  assignee: StaffContact | null;
  team: NamedOption | null;
  report: TicketReport;
  returned: { reason: string | null; by: string | null } | null;
  cancelReason: string | null;
  requestFiles: RecordFile[];
  resultFiles: RecordFile[];
  closingFiles: RecordFile[];
  workLogs: TicketWorkLog[];
  comments: RecordComment[];
  events: TicketEvent[];
  actions: TicketAction[];
  canComment: boolean;
}

type CallLogStatus = CallLogListItem["status"];

/** `GET /customers/:id/coordination` — only what this viewer may see is counted. */
export interface CustomerCoordination {
  /** 0 = no branches, or no right to see them. */
  branchCount: number;
  /** `null` = no right to the Ticket menu. */
  tickets: {
    total: number;
    counts: Record<TicketStatus, number>;
    recent: {
      id: string;
      ticketNo: string;
      subject: string;
      status: TicketStatus;
      assigneeName: string | null;
      /** `null` = the customer itself, not a branch. */
      branchName: string | null;
      updatedAt: string | null;
    }[];
  } | null;
  /** `null` = no right to the Call log menu. */
  callLogs: {
    total: number;
    counts: Record<CallLogStatus, number>;
    recent: {
      id: string;
      callLogNo: string;
      subject: string;
      status: CallLogStatus;
      channelName: string | null;
      branchName: string | null;
      contactedAt: string;
    }[];
  } | null;
  services: {
    name: string;
    /** From the asset register; `null` = no right to it. */
    inUse: number | null;
    openTickets: number;
    tickets: number;
    lastOpenedAt: string | null;
  }[];
}
