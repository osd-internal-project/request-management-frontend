/** `GET /admin/coordination/*` — core-service, `admin.coordination.manage`. */

export type OptionKind =
  | "call_log_type"
  | "channel"
  | "sub_status"
  | "cause"
  | "solution_type"
  | "priority"
  | "work_log_type";

export type SubStatusOf =
  | "in_progress"
  | "on_hold"
  | "finished"
  | "completed"
  | "cancelled";

/** `24` = every hour counts; `8` = working hours, one working day being 8 hours. */
export type Coverage = "24" | "8";

export interface CoordinationOption {
  id: string;
  kind: OptionKind;
  name: string;
  description: string | null;
  forStatus: SubStatusOf | null;
  active: boolean;
}

export interface TicketJobType {
  id: string;
  name: string;
  requestTypes: string[];
  priorityIds: string[];
  /** A Prisma Decimal, so a string on the wire. `null` = no time set. */
  hours: string | null;
  coverage: Coverage;
  active: boolean;
}

export interface TicketWorkType {
  id: string;
  parentId: string | null;
  /** 1 = category, 2 = group, 3 = the product or service itself. */
  level: number;
  name: string;
  productCode: string | null;
  active: boolean;
}

export interface SymptomLevel {
  priorityId: string;
  hours: number;
  coverage: Coverage;
}

/** One symptom with one set of times, shared by every product in it. */
export interface TicketSymptomGroup {
  ids: string[];
  name: string;
  /** `null` = every Request Type except Incident. */
  requestType: string | null;
  active: boolean;
  workTypeIds: string[];
  levels: SymptomLevel[];
}

interface Person {
  id: string;
  displayName: string;
}

export interface TicketTeam {
  id: string;
  name: string;
  head: Person | null;
  /** From the org chart; edited there. */
  members: Person[];
  /** Added here, and only for Tickets. */
  extraMembers: Person[];
  empty: boolean;
}

export interface CoordinationSettings {
  options: Record<OptionKind, CoordinationOption[]>;
  jobTypes: TicketJobType[];
  workTypes: TicketWorkType[];
  symptoms: TicketSymptomGroup[];
  teams: TicketTeam[];
}
