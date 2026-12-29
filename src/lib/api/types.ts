/**
 * The shapes the backend actually returns.
 *
 * This file is the **single** definition of each payload: the API modules
 * return these, and the components that render them import from here. When a
 * component kept its own copy the two drifted, and every page that passed one
 * to the other stopped type-checking — which is what happened here.
 *
 * No index signatures. `{ id: string; [key: string]: unknown }` type-checks
 * against anything and therefore proves nothing; it also hides the fields the
 * screens actually read, so a rename in the backend fails silently at runtime
 * instead of loudly at build time.
 */

/** The §11.1 envelope every list endpoint returns. */
export interface Paginated<T> {
  data: T[];
  page: number;
  page_size: number;
  total: number;
}

/* -------------------------------------------------------------------------- */
/* Identity                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * A realm account from `GET /users/keycloak`, enriched with the two facts this
 * system owns rather than Keycloak: job title and team (D-07/D-08).
 *
 * Both are null for an account that exists in the realm but has never signed
 * in here, so it has no local profile yet.
 */
export interface KeycloakUser {
  id: string;
  username: string;
  displayName: string;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  /**
   * This system's status, not the realm's `enabled` flag — the two are
   * different facts and this screen now reports the former.
   */
  status: "ACTIVE" | "SUSPENDED";
  position: string | null;
  /** HR's staff number, e.g. `EMP-094`. Format varies — never a key. */
  employeeId: string | null;
  /** Desk extension. Shared between people in several cases. */
  extension: string | null;
  /** ISO string; only the date part means anything. */
  startWork: string | null;
  phone: string | null;
  orgUnitName: string | null;
  /** Groups this person heads, in the company the viewer is looking at. */
  managedUnitNames: string[];
  /** System role names held in that company (ROLE-04). */
  roles: string[];
}

/**
 * A colleague from `GET /users` — the picker used when a screen has to name a
 * person (§11.2).
 *
 * `orgUnitId` travels with the row so a form can narrow the list to one team
 * without reaching for `GET /admin/org-units`, which needs `admin.org.manage`
 * and would 403 for every ordinary requester.
 */
export interface DirectoryUser {
  id: string;
  displayName: string;
  username: string;
  email: string | null;
  /** The HR job title, free text. */
  position: string | null;
  /** HR's staff number, e.g. `EMP-094`. Format varies — never a key. */
  employeeId: string | null;
  /** Desk extension. Shared between people in several cases. */
  extension: string | null;
  /** Start date as an ISO string; only the date part means anything. */
  startWork: string | null;
  /** Contact number exactly as the previous system recorded it. */
  phone: string | null;
  orgUnitId: string | null;
  orgUnitName: string | null;
}

/** A node of the A3 org tree from `GET /admin/org-units`. */
export interface OrgUnitNode {
  id: string;
  code: string;
  name: string;
  kind: "COMPANY" | "DIVISION" | "DEPARTMENT" | "POSITION" | "TEAM";
  parentId: string | null;
  active: boolean;
  managerUserId: string | null;
  managerDisplayName: string | null;
  memberCount: number;
}

/**
 * One grant on screen A4: this group may see that group's work.
 *
 * The level an administrator picks (บริษัท / ฝ่าย / แผนก / ตำแหน่ง) is the
 * viewer's `kind`, so it is not a field of its own — a group's level is
 * already a property of the group.
 */
export interface OrgUnitScopeRow {
  id: string;
  /**
   * Exactly one of each pair is set — a group grant or a person grant.
   *
   * Two nullable columns rather than a kind discriminator, because that is
   * what the database stores under its CHECK constraint; a third shape in
   * between would be a third thing to keep in step.
   */
  viewerOrgUnitId: string | null;
  viewerUserId: string | null;
  targetOrgUnitId: string | null;
  targetUserId: string | null;
  /** Whether the grant reaches the groups beneath the target. */
  includeDescendants: boolean;
  /**
   * What the viewer may *do* with those requests, beyond reading them
   * (7 ก.ย. 2569).
   *
   * Codes from the backend's `SCOPE_PERMISSIONS`. Empty means read-only. The
   * grant is always intersected with what the holder's roles carry, so a code
   * here is a ceiling, never a grant of its own.
   */
  permissions: string[];
  /**
   * The single switch this replaced, still returned so an older client keeps
   * working. Derived from `permissions`; nothing on this screen reads it.
   */
  canAct: boolean;
  viewer: { id: string; name: string; kind: OrgUnitNode["kind"] } | null;
  viewerUser: ScopePerson | null;
  target: { id: string; name: string; kind: OrgUnitNode["kind"] } | null;
  targetUser: ScopePerson | null;
}

/** One end of a grant that names a person rather than a group. */
export interface ScopePerson {
  id: string;
  displayName: string;
  username: string;
}

/**
 * The chart as a requester sees it — shape only, no manager, no member count.
 *
 * Declared separately from `OrgUnitNode` rather than derived from it, to match
 * the backend: a field added for the admin screen must not become readable by
 * everybody just because the two types were linked.
 */
export interface OrgUnitShape {
  id: string;
  code: string;
  name: string;
  kind: OrgUnitNode["kind"];
  parentId: string | null;
  /** A switched-off team: drawn in the tree, but not choosable. */
  active: boolean;
}

/** AUTH-04: signed in, but not yet placed in the org chart. */
export interface UnassignedUser {
  id: string;
  username: string;
  displayName: string;
  firstName?: string;
  lastName?: string;
  firstLoginAt: string | null;
  keycloakRoles: string[];
}

/** A row of the A3 member panel, with the role and scope it renders. */
export interface OrgMember {
  id: string;
  username: string;
  displayName: string;
  employeeId: string | null;
  firstName?: string;
  lastName?: string;
  roles: { id: string; code: string; name: string; source: string }[];
  supervisor: { id: string; displayName: string } | null;
  keycloakRoles: string[];
}

/* -------------------------------------------------------------------------- */
/* Requests                                                                    */
/* -------------------------------------------------------------------------- */

/** A configured request type from `GET /request-types` (REQ-01). */
/** One field declared by a type's `formSchema` (REQ-01). */
/**
 * One field of a type's form.
 *
 * `formSchema` reaches the browser exactly as it sits in the database — the API
 * passes the Prisma JSON column straight through — so the `x-` extension keys
 * a type is authored with arrive verbatim. Read them through the helpers below
 * rather than in components: the bare `sensitive` / `multiline` spellings were
 * what the UI checked for a while, and since nothing ever wrote them, the
 * sensitive badge and every textarea silently never rendered.
 */
export interface FormSchemaProperty {
  type?: string;
  title?: string;
  description?: string;
  enum?: string[];
  /** `date` (`YYYY-MM-DD`) or `date-time` (ISO 8601 with offset). */
  format?: string;
  minimum?: number;
  maximum?: number;
  maxLength?: number;
  /** Boolean only: what to call `true` / `false`. Read through `booleanLabelsOf`. */
  "x-true-label"?: string;
  "x-false-label"?: string;
  /** SCOPE-04 — rendered with the "เห็นเฉพาะสายอนุมัติ" badge. */
  "x-sensitive"?: boolean;
  /** A long answer; rendered as a textarea rather than a single line. */
  "x-multiline"?: boolean;
  /** Share of a form row, set on A2. Read through `fieldWidthOf`; absent = the screen's default. */
  "x-width"?: FieldWidth;
  /** Picks from a master list instead of free text — `cost_centers` today. */
  "x-options-source"?: string;
  /** Another module reads this field (`disbursement.purpose`); the form editor shows it. */
  "x-bind"?: string;
  /**
   * CD-80 — worked out by the system, never typed: shown read-only and
   * recomputed by the server on save. See `src/lib/computed-fields.ts`.
   */
  "x-computed"?: {
    kind: "margin_pct";
    value: string;
    discount_pct?: string;
    cost: string;
  };
  /**
   * Display position, ascending.
   *
   * Required because `formSchema` is a `jsonb` column and Postgres does not
   * preserve key order — it returns keys sorted by length, which is how the
   * screen ended up showing เหตุผล first. JSON Schema has no ordering of its
   * own, so the order has to be carried as data.
   */
  "x-order"?: number;
  /**
   * A table: `items` carries the columns as a schema of its own.
   *
   * Plain JSON Schema, like `maxLength` and `minimum` above — the system's own
   * concerns are the keys spelled `x-`. One level only: the backend refuses a
   * table inside a table, and so does the grid that draws it.
   */
  items?: FormSchema;
  /** How many rows the person filling it in may add. Absent = no cap. */
  maxItems?: number;
  /** Pre-`x-` spellings, still accepted so an older type keeps working. */
  sensitive?: boolean;
  multiline?: boolean;
}

/** SCOPE-04: does this field carry the "เห็นเฉพาะสายอนุมัติ" badge? */
export function isSensitiveField(property: FormSchemaProperty): boolean {
  return property["x-sensitive"] ?? property.sensitive ?? false;
}

export function isMultilineField(property: FormSchemaProperty): boolean {
  return property["x-multiline"] ?? property.multiline ?? false;
}

export const FIELD_WIDTHS = ["third", "half", "full"] as const;
export type FieldWidth = (typeof FIELD_WIDTHS)[number];

/**
 * The width an admin set, else the screen's own default.
 *
 * A long answer and a table take the whole row when unset — neither fits a
 * column — and everything else takes `fallback`, which differs per screen
 * (half on a form, a third on the read-only detail).
 */
export function fieldWidthOf(
  property: FormSchemaProperty,
  fallback: FieldWidth,
): FieldWidth {
  const set = property["x-width"];
  if (set && FIELD_WIDTHS.includes(set)) return set;
  if (isMultilineField(property) || property.type === "array") return "full";
  return fallback;
}

/** What a field is, for editing and rendering. Mirrors `typeOf` in core-service `form-schema.ts`. */
export type FieldKind =
  "text" | "number" | "boolean" | "date" | "datetime" | "select" | "table";

export function fieldKindOf(property: FormSchemaProperty): FieldKind {
  if (property.enum?.length) return "select";
  if (property.type === "array") return "table";
  if (property.type === "number" || property.type === "integer")
    return "number";
  if (property.type === "boolean") return "boolean";
  if (property.format === "date") return "date";
  if (property.format === "date-time") return "datetime";
  return "text";
}

export function booleanLabelsOf(property: FormSchemaProperty): {
  readonly yes: string;
  readonly no: string;
} {
  return {
    yes: property["x-true-label"]?.trim() || "ใช่",
    no: property["x-false-label"]?.trim() || "ไม่ใช่",
  };
}

/** Unordered fields sink below ordered ones instead of jumping to the top. */
export function fieldOrder(property: FormSchemaProperty): number {
  return property["x-order"] ?? Number.MAX_SAFE_INTEGER;
}

export interface FormSchema {
  required?: string[];
  properties?: Record<string, FormSchemaProperty>;
}

/** One entry of `requiredDocs` / `returnReasonCodes`. */
export interface CodedLabel {
  code: string;
  name: string;
}

/** One entry of `requiredDocs`; `required` absent means required. */
export interface RequiredDoc extends CodedLabel {
  required?: boolean;
}

/** True when the attachment has stored bytes behind it. */
export function hasStoredFile(attachment: RequestAttachment): boolean {
  return !attachment.storageKey.startsWith("pending://");
}

/** Older rows have no flag and stay required, matching the backend. */
export function isRequiredDoc(doc: RequiredDoc): boolean {
  return doc.required !== false;
}

/** CD-67 — ระดับความรุนแรงของเคส, worst first. */
export type RequestSeverity = "critical" | "high" | "medium" | "low";
export const REQUEST_SEVERITIES: RequestSeverity[] = [
  "critical",
  "high",
  "medium",
  "low",
];
export type SeverityTargets = Record<
  RequestSeverity,
  { responseHours: number; resolutionHours: number }
>;

/** CD-67 — what A2 offers when a type is first made a case (same as the backend). */
export const DEFAULT_SEVERITY_TARGETS: SeverityTargets = {
  critical: { responseHours: 1, resolutionHours: 4 },
  high: { responseHours: 4, resolutionHours: 24 },
  medium: { responseHours: 8, resolutionHours: 72 },
  low: { responseHours: 24, resolutionHours: 120 },
};

export interface RequestType {
  id?: string;
  code: string;
  name: string;
  /** What the type is for, written on A2. Plain text; null or absent = none. */
  description?: string | null;
  /** CD-67 — set = a case type: severity required, clocks from these targets. */
  severityTargets?: SeverityTargets | null;
  /**
   * The team that receives this type — §16 A2's `ทีมผู้รับ`.
   *
   * A **default**, not a routing rule: it preselects the team on the submit
   * screen and the requester may send the request elsewhere.
   */
  receiverOrgUnitId?: string | null;
  /** Joined by `GET /request-types` so the submit screen can name the team. */
  receiverOrgUnit?: { id: string; name: string } | null;
  /** ผู้รับเรื่องประจำ type. Set → every request goes to this person; null → requester picks. */
  receiverUserId?: string | null;
  receiverUser?: { id: string; displayName: string } | null;
  /**
   * How the chain is chosen at submit. Seed shape:
   * `{ mode: 'standard_chain', amount_field: 'deal_value' }` — `amount_field`
   * names the form field APV-02 measures against the matrix ceilings, so a
   * type without one cannot be routed.
   */
  approvalPolicy?: { mode?: string; amount_field?: string } | null;
  /** The form is data, not code — §16 หน้าที่ 3 renders straight from this. */
  formSchema?: FormSchema;
  /**
   * The form the receiver fills in before completing. Null for a type where
   * accepting and finishing is the whole of the receiver's part.
   */
  receiverFormSchema?: FormSchema | null;
  requiredDocs?: RequiredDoc[];
  returnReasonCodes?: CodedLabel[];
  slaHours?: number | null;
  /** How much of the clock counts — see `SlaCoverage` on the backend. */
  slaCoverage?: SlaCoverage;
  /** When the clock starts counting — see `SlaStart` on the backend. */
  slaStartsAt?: SlaStart;
  /** A request sent to the team alone: queue it (POOL) or pick a member (AUTO). */
  receiveMode?: ReceiveMode;
  /** Hours before the deadline the holder is warned; null = at 75% of the time used. */
  slaWarnHours?: number | null;
  /**
   * Groups allowed to raise this type, each covering its subtree.
   * **Empty means every group may** — that is the default, not "nobody".
   */
  eligibleUnits?: { orgUnitId: string }[];
  /** REQ-03 — whether ยื่นคำขอ demands a `รหัสอ้างอิง` for this type. */
  refRequired?: boolean;
  /** Child types the receiver raises under a request of this type. */
  subRequestTypes?: SubRequestTypeRule[];
  active?: boolean;
}

/** One checklist entry; a required one blocks `complete` until raised. */
export interface SubRequestTypeRule {
  code: string;
  required: boolean;
}

export const FLOW_CONDITION_OPS = [
  "gt",
  "gte",
  "lt",
  "lte",
  "eq",
  "neq",
  "in",
] as const;
export type FlowConditionOp = (typeof FLOW_CONDITION_OPS)[number];

/** `{ field, op, value }` over the request's answers; see `request-flow.ts`. */
export interface FlowCondition {
  field: string;
  op: FlowConditionOp;
  value: unknown;
}

/** Who carries the work on entering a step. */
export type FlowAssigneeRule =
  { type: "keep" } | { type: "requester" } | { type: "user"; userId: string };

/** v2: the status a step sits under; who holds it follows from it. */
export type FlowStepScope =
  | "draft"
  | "returned"
  | "submitted"
  | "in_progress"
  | "pending_approval"
  | "approved";

/** v2: who receives a `submitted` or `in_progress` step on entry. */
export type FlowReceiverRule =
  | { type: "keep" }
  | { type: "receiver" }
  | { type: "user"; userId: string }
  | { type: "step"; stepCode: string };

export interface RequestFlowStep {
  code: string;
  name: string;
  sortOrder: number;
  formSchema: FormSchema | null;
  subRequestTypes: SubRequestTypeRule[];
  requiresApproval: boolean;
  assigneeRule: FlowAssigneeRule | null;
  slaHours: number | null;
  /** v2 only; v1 steps all sit under `in_progress`. */
  scopeStatus?: FlowStepScope;
  approvalLevels?: MatrixLevel[] | null;
  returnToStepCode?: string | null;
  requiredDocs?: RequiredDoc[];
  receiverRule?: FlowReceiverRule | null;
}

export interface RequestFlowTransition {
  fromStepCode: string;
  toStepCode: string;
  sortOrder: number;
  condition: FlowCondition | null;
  backward: boolean;
}

/** A step as `GET :code/flows/suggested` returns it (the publish body's shape). */
export interface SuggestedStep {
  code: string;
  name: string;
  scope_status: FlowStepScope;
  form_schema?: Record<string, unknown>;
  required_docs?: RequiredDoc[];
  sub_request_types?: SubRequestTypeRule[];
  approval_levels?: MatrixLevel[];
  return_to_step?: string;
}

export interface SuggestedFlow {
  steps: SuggestedStep[];
  transitions: { from_step: string; to_step: string }[];
}

/** One published, immutable version of a type's step flow. */
export interface RequestFlowVersion {
  id: string;
  version: number;
  publishedAt: string;
  publishedBy: string | null;
  /** 1: steps inside in_progress; 2: steps cover the whole path. */
  schemaVersion?: number;
  steps: RequestFlowStep[];
  transitions: RequestFlowTransition[];
}

/** One stay of a request in one flow step. */
export interface RequestStepRun {
  id: string;
  stepCode: string;
  enteredAt: string;
  leftAt: string | null;
  outcome: string | null;
}

/** The detail endpoint's answer to "where can the work go from here". */
export interface FlowMoves {
  schema_version?: number;
  /** v2: the current step's status scope; null on v1. */
  scope?: FlowStepScope | null;
  /** v2: who acts on the current step; null while it awaits approval. */
  holder_user_id?: string | null;
  current: string;
  forward: string | null;
  backward: string[];
  is_last: boolean;
  requires_approval: boolean;
  checklist: NamedSubRequestType[];
}

/** A checklist entry as the submit snapshot keeps it. */
export interface NamedSubRequestType extends SubRequestTypeRule {
  name: string;
}

/** Checklist types with no child other than a cancelled or rejected one. */
export function unraisedSubRequests<T extends SubRequestTypeRule>(
  items: readonly T[],
  children: readonly { typeCode: string; status: string }[],
): T[] {
  return items.filter(
    (item) =>
      !children.some(
        (child) =>
          child.typeCode === item.code &&
          child.status !== "cancelled" &&
          child.status !== "rejected",
      ),
  );
}

/**
 * SUP-01 — the working window a business-hours SLA is measured against.
 *
 * One per company. Minutes from midnight rather than a time string because
 * that is what the arithmetic wants, and the screen renders them back.
 */
export interface HolidayCalendarRow {
  id: string;
  companyId: string;
  name: string;
  workdayStartMinute: number;
  workdayEndMinute: number;
  /** Lunch break inside the window; null = none. */
  breakStartMinute?: number | null;
  breakEndMinute?: number | null;
  workingWeekdays: number[];
  holidays: string[];
}

/** `H24X7` elapsed · `H8X7` office hours daily · `H8X5` office hours, Mon–Fri. */
export const SLA_COVERAGES = ["H24X7", "H8X7", "H8X5"] as const;

export type SlaCoverage = (typeof SLA_COVERAGES)[number];

/** When the work clock starts: at ยื่น, or at the first รับ/มอบหมาย (the backend default). */
export const SLA_STARTS = ["SUBMIT", "RECEIVE"] as const;

export type SlaStart = (typeof SLA_STARTS)[number];

/** 17 ธ.ค. 2569 — mirrors `ReceiveMode` on the backend. */
export const RECEIVE_MODES = ["POOL", "AUTO"] as const;
export type ReceiveMode = (typeof RECEIVE_MODES)[number];

/**
 * REQ-07 — one line of the append-only timeline.
 *
 * `actorLabel` is set instead of `actorId` when the system acted (an
 * escalation, an auto-transition): §16 หน้าที่ 4 prints those rows as `ระบบ`,
 * and putting a person's name on them would credit somebody who did nothing.
 */
export interface RequestEventRow {
  id: string;
  seq: number;
  type: string;
  actorId: string | null;
  actorLabel: string | null;
  fromStatus: string | null;
  toStatus: string | null;
  data: Record<string, unknown> | null;
  createdAt: string;
  /** Joined so the timeline can print a name instead of an id. */
  actor?: { displayName: string; employeeId?: string | null } | null;
  /** A move of the work: who had it (null = a team's queue) and who has it now. */
  moved?: {
    from: { displayName: string } | null;
    to: { displayName: string } | null;
    /** The receiving team, when it changed with the move. */
    team?: { from: string | null; to: string };
  };
}

/** One rung as หน้าที่ 4 draws it, with the decision already made or not. */
export interface RequestDetailStep {
  stepNo: number;
  approverRole: string;
  approverUserId: string | null;
  /** Everyone who may decide this step; any one of them is enough. */
  candidateUserIds: string[];
  status: string;
  decision: string | null;
  decidedAt: string | null;
  /**
   * The decider's own words, required on approve / reject / send_back.
   *
   * Shown beside the step rather than only in the timeline: the stepper is
   * where a reader looks to find out what happened at a level, and a decision
   * without its reason sends them hunting in the other column.
   */
  note: string | null;
  approver: { displayName: string; employeeId?: string | null } | null;
  /** `any`: one candidate decides; `all`: every candidate approves. */
  mode?: "any" | "all";
  /** `reject_or_return` lets an approval go without a note. */
  noteRequired?: "always" | "reject_or_return";
  /** Why a `skipped` step was never asked. */
  skipReason?: "condition" | "same_approver" | null;
  votes?: { userId: string; decision: string }[];
}

/** H2.2 — one note somebody left on a request. */
export interface RequestComment {
  id: string;
  body: string;
  createdAt: string;
  author: { displayName: string; employeeId?: string | null } | null;
}

/** One node of the สายคำขอ panel. */
export interface RequestTreeNode {
  id: string;
  requestNo: string | null;
  typeCode: string;
  status: string;
  parentRequestId: string | null;
  ancestorIds: string[];
  /** The parent's flow step this child was raised in, if any. */
  parentStepCode?: string | null;
  requester: { displayName: string } | null;
  assignee: { displayName: string } | null;
  receiver: { displayName: string } | null;
}

/** A sub-request not finished yet, at any level under a main request. */
export interface OpenSubRequest {
  id: string;
  requestNo: string | null;
  typeCode: string;
  typeName: string;
  status: string;
  parentRequestId: string | null;
  parentStepCode: string | null;
  /** 1 = raised directly under the main request. */
  depth: number;
  requester: { id: string; displayName: string } | null;
  holder: { id: string; displayName: string } | null;
  /** Why it stays when the main request is cancelled with everything under it. */
  cancelBlocked: string | null;
  /** Raised by whoever is responsible for the main request now: may go along with it. */
  movable: boolean;
  hasDisbursement: boolean;
  workerIds: string[];
  approverIds: string[];
}

/** What `GET /requests/:id/sub-requests/summary` answers. */
export interface SubRequestSummary {
  open: OpenSubRequest[];
  /** On a checklist with its warning on, and never raised; `stepCode` when it is a step's. */
  missing: { code: string; name: string; stepCode: string | null }[];
}

/** What becomes of the open sub-requests when their main request is cancelled. */
export type SubRequestChoice = "cancel" | "keep";

/** What `GET /requests/:id/tree` answers. */
export interface RequestTree {
  /** Shallow on purpose: a child shows who it came from, not their contents. */
  parent: {
    id: string;
    requestNo: string | null;
    typeCode: string;
    status: string;
  } | null;
  descendants: RequestTreeNode[];
}

/**
 * A person the detail screen introduces, not merely names.
 *
 * `orgUnit` is their current team, which is not the same fact as the request's
 * own `receiverOrgUnitId` — that one is a snapshot of where the work sat when
 * it was raised and deliberately carries no name.
 *
 * These endpoints return raw Prisma rows with no response DTO on the server
 * (there is no `ResponseDto` anywhere under `requests/`), so this interface is
 * the only contract there is. Widening or narrowing a `select` in
 * `request.repository.ts` changes the payload with nothing to catch it —
 * change the two together.
 */
export interface RequestPerson {
  id: string;
  displayName: string;
  /** HR's staff number, e.g. `EMP-094`; null for accounts without one. */
  employeeId?: string | null;
  position: string | null;
  email: string | null;
  extension: string | null;
  phone: string | null;
  orgUnit?: { name: string } | null;
}

/** The full request as หน้าที่ 4 needs it. */
export interface RequestDetail extends Omit<
  RequestRow,
  "approvalCases" | "requester" | "receiver" | "assignee"
> {
  /** Richer than the list's two columns — see {@link RequestPerson}. */
  requester?: RequestPerson | null;
  receiver?: RequestPerson | null;
  assignee?: RequestPerson | null;
  approvalCases?: {
    /** Needed to decide on the case from the request screen. */
    id: string;
    status?: string;
    subjectType?: string;
    currentStep: number;
    /** Null on a case a v2 flow step opened — no published matrix behind it. */
    matrixVersion: number | null;
    amount: string | null;
    steps: RequestDetailStep[];
  }[];
  formData?: Record<string, unknown>;
  /** H2.2 ข้อ 3 — what the receiver filled in, if the type asks for anything. */
  receiverFormData?: Record<string, unknown>;
  companyId?: string;
  requesterId?: string;
  /** Who the ticket was handed to, and who is carrying it now. */
  receiverUserId?: string | null;
  assigneeUserId?: string | null;
  /** The team it was sent to — seeded from the type, changeable by the requester. */
  receiverOrgUnitId?: string | null;
  parentRequestId?: string | null;
  submittedAt?: string | null;
  cancelReason?: string | null;
  requestType?: RequestType;
  /**
   * The type's configuration **as it stood at submit** (REQ-01).
   *
   * The server validates a return reason against this before falling back to
   * the live type (`requests.service.ts:706`), so anything offering the user a
   * choice must read it the same way round. A request in flight is judged by
   * the rules it was raised under, not by whatever an admin saved since.
   */
  typeSnapshot?: {
    /** What this type of request means, as the admin worded it at submit. */
    description?: string | null;
    requiredDocs?: RequiredDoc[];
    returnReasonCodes?: CodedLabel[];
    /** REQ-01: what finishing this request requires, fixed at submit. */
    receiverFormSchema?: FormSchema | null;
    /** The sub-request checklist as it stood at submit, names attached. */
    subRequestTypes?: NamedSubRequestType[];
  } | null;
  /** The step flow pinned at submit; null runs the fixed lifecycle. */
  flowVersionId?: string | null;
  currentStepCode?: string | null;
  /** Answers to each step's form, keyed by step code. */
  stepFormData?: Record<string, Record<string, unknown>>;
  flowVersion?: {
    id: string;
    version: number;
    steps: Pick<
      RequestFlowStep,
      | "code"
      | "name"
      | "sortOrder"
      | "formSchema"
      | "subRequestTypes"
      | "requiresApproval"
      | "scopeStatus"
      | "requiredDocs"
    >[];
  } | null;
  stepRuns?: RequestStepRun[];
  /** Where `advance` may go from the current step; null without a flow. */
  flow_moves?: FlowMoves | null;
  /** Sent back as `expected_updated_at` so a save over someone else's answers `REQ_STALE`. */
  updatedAt?: string;
  /** Who may edit which side now, from the rules the save routes run. */
  edit_rules?: EditRules;
  attachments?: RequestAttachment[];
  events?: RequestEventRow[];
  comments?: RequestComment[];
}

/** REQ-03 — a stored document; download via `attachmentFileUrl`. */
export interface RequestAttachment {
  id: string;
  requestId: string;
  docCode: string | null;
  /** `pending://…` marks a row saved before file storage; it has no file. */
  storageKey: string;
  fileName: string;
  /** `null` = แนบก่อนตั้งรูปแบบเลขไฟล์ */
  fileNo: string | null;
  mimeType: string;
  sizeBytes: number;
  deletedAt: string | null;
  /** Splits the requester's documents from the work's files on the detail page. */
  uploadedById?: string | null;
}

/** Why a field keeps its submitted value: another module reads it, a ladder tests it, or it is computed. */
export type LockReason = "bound" | "approval_condition" | "computed";

export interface EditRules {
  requester_can_edit: boolean;
  receiver_can_edit: boolean;
  /** Filled only while the requester edits a request already sent. */
  locked_fields: Record<string, LockReason>;
  /** The flow step whose form an approver is checking and its worker may still correct. */
  judged_step_code?: string | null;
  /** Somebody already approved: an edit now sends it back to the first level. */
  edit_restarts_approval?: boolean;
}

/** Whose data an edit touched: the request's (form, documents) or the work's. */
export type EditSide = "requester" | "receiver";

/** One changed answer in a `request.edited` event; a sensitive one carries no values. */
export interface FieldChange {
  field: string;
  title: string;
  before?: unknown;
  after?: unknown;
  sensitive?: true;
}

/** `RequestEvent.data` of `request.edited`. */
export interface RequestEditData {
  side: EditSide;
  /** The request's status when it was edited. */
  status: string;
  fields?: FieldChange[];
  files_added?: string[];
  files_removed?: string[];
  /** Somebody had approved, and is asked again from the first level. */
  approval_restarted?: boolean;
}

/**
 * APV-02 — the route a request would take, computed before it is submitted.
 *
 * The ceilings are gone (31 ส.ค. 2569): a ladder is a list of levels, so there
 * is no tier to report and no approver "excluded by amount" to explain. What
 * is left is the steps and who can decide each one.
 */
export interface ChainPreview {
  amount: string | null;
  currency: string;
  steps: {
    step_no: number;
    /** What the ladder said: `supervisor:N` or `org`. */
    position: string;
    /** The first candidate — who the step is shown as waiting on. */
    user_id: string | null;
    display_name: string | null;
    /** Everyone who could decide it; any one of them is enough. */
    candidate_user_ids: string[];
    /** Only on a level of a v2 flow's approval step: which step it belongs to. */
    step_code?: string;
    step_name?: string;
  }[];
}

/**
 * APV-02 for a type on a v2 flow — its approval steps, with who decides each.
 *
 * Such a type routes off no matrix: the ladders sit on the flow's steps, so
 * `ChainPreview` asked by subject cannot see them. Split where the work first
 * reaches the receiving side, which is how หน้าที่ 3 lays the route out.
 */
export interface FlowChainPreview {
  /** False: no v2 flow, and the matrix ladders are what route this type. */
  flow_v2: boolean;
  before_work: ChainPreview["steps"];
  after_work: ChainPreview["steps"];
}

/**
 * A row of §16 หน้าที่ 2. The clock drives the `ครบกำหนด` badge and the chain
 * drives `ขั้นปัจจุบัน`, so both arrive with the row rather than per-row.
 */
export interface RequestRow {
  id: string;
  requestNo: string | null;
  typeCode: string;
  /** Who raised it — only the scope-wide list has a use for this. */
  requester?: { id: string; displayName: string; employeeId?: string | null };
  /**
   * Who the ticket was handed to, and who is carrying it now.
   *
   * Both have travelled with every list row since 9 ก.ย. 2569 and were simply
   * not declared here, so the column that should have shown them read `—`
   * while the answer sat unread in the response.
   */
  receiver?: { id: string; displayName: string; employeeId?: string | null } | null;
  assignee?: { id: string; displayName: string; employeeId?: string | null } | null;
  refType: string | null;
  refId: string | null;
  status: string;
  dueAt: string | null;
  /** วันที่ต้องการ (28 ธ.ค. 2569). Read through `neededByOf`: old rows may still hold it in the form. */
  neededByDate?: string | null;
  /** Null = submitted before the 28 ธ.ค. 2569 SLA rules, or still a draft. */
  slaRules?: number | null;
  /** Set while the person it was handed to has not pressed รับเรื่อง. */
  handoverAt?: string | null;
  handoverFromUserId?: string | null;
  handoverByUserId?: string | null;
  /** วันติดตาม of the current hold. */
  holdUntil?: string | null;
  /** When the work was done — the badge measures a finished request here, never today. */
  completedAt?: string | null;
  createdAt: string;
  requestType?: { name: string };
  /**
   * `breachedAt` travels so the badge and the `overdue=true` filter agree —
   * the server narrows on the clock, not on `dueAt`.
   */
  slaClock?: {
    state: string;
    dueAt: string | null;
    breachedAt?: string | null;
    /** The deadline is วันที่ต้องการ: no pause moves it. */
    dueFixed?: boolean | null;
    /** Working time past the SLA budget; set for a `breached` clock (Phase 3). */
    overrunMs?: number | null;
    /** Set for a `paused` clock with an hour budget; `remainingMs` < 0 once past it. */
    paused?: { budgetMs: number; remainingMs: number; started: boolean } | null;
    /** CD-67 — the response clock, cases only. */
    responseDueAt?: string | null;
    respondedAt?: string | null;
    responseBreachedAt?: string | null;
  } | null;
  /** CD-67 — ระดับความรุนแรง (เฉพาะเคส). */
  severity?: RequestSeverity | null;
  /**
   * หน้าลูกค้าเท่านั้น — เป็นเคส: มีระดับความรุนแรง หรือเป็นใบสั่งงานบริการ
   * (ใบที่ผูกจากคำขอเดิมไม่มีระดับความรุนแรง).
   */
  isCase?: boolean;
  approvalCases?: {
    /** The decision endpoint addresses the case, not the request. */
    id?: string;
    currentStep: number;
    steps: { stepNo: number; approverRole: string }[];
  }[];
  /**
   * What this viewer may do with this row, decided by the backend.
   *
   * The same table `assertMayAct` consults, so a button offered here is one the
   * handler behind it will honour. Never recomputed on the client: the row does
   * not carry the org-chart facts the answer depends on, and a second rule
   * would drift from the one that is enforced.
   *
   * Optional because a page rendered against an older backend simply gets no
   * buttons, which is the behaviour every list had before 4 ก.ย. 2569.
   */
  available_actions?: string[];
}

/* -------------------------------------------------------------------------- */
/* Approvals                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * One rung of a chain. `approverUserId` is who the matrix named and
 * `decidedByUserId` is who actually acted — they differ under a delegation,
 * and APV-06 requires the history to keep both.
 */
export interface ApprovalStep {
  id: string;
  stepNo: number;
  approverRole: string;
  approverUserId: string | null;
  status: string;
  decision: string | null;
  note: string | null;
  decidedByUserId: string | null;
  delegationId: string | null;
}

export interface ApprovalCase {
  id: string;
  subjectType: string;
  subjectId: string;
  /** Null for a subject with no amount — not every case is money. */
  amount: string | null;
  currency: string | null;
  status: string;
  currentStep: number;
  createdBy: string | null;
  createdAt: string;
  payload: Record<string, unknown> | null;
  steps: ApprovalStep[];
  /** Set when the case was opened for a Platform Request (APV-07). */
  requestId?: string | null;
}

/**
 * One band of the A1 ladder as it was published **before 31 Aug 2026**.
 *
 * Still read so an older version can be displayed and the cases routed under
 * it explained; nothing writes this shape any more.
 */
export interface MatrixTier {
  upto: string | null;
  chain: string[];
}

/**
 * One level of the ladder.
 *
 * `supervisor` follows the requester's own line of management — `up: 1` is the
 * head of the group they sit in, `2` the department above it. `org` names
 * groups; with `userIds` those people approve, without it the groups' heads do.
 */
/** Per-level rules; absent keys keep the default (any / always / no condition). */
export interface MatrixLevelOptions {
  /** Flow v2 approval steps: whose chart a `supervisor` level climbs. */
  chartOf?: "requester" | "worker";
  mode?: "any" | "all";
  noteRequired?: "always" | "reject_or_return";
  condition?: FlowCondition;
  slaHours?: number;
  /** ส่งอนุมัติผ่าน LINE: the `approval.line` workflow trigger; absent = no LINE card. */
  line?: { workflowTriggerId: string };
}

export type MatrixLevel = MatrixLevelOptions &
  (
    | { type: "supervisor"; up: number }
    | { type: "org"; orgUnitIds: string[]; userIds?: string[] }
  );

export interface ApprovalMatrixVersion {
  /** Who published it — a userId; A1 resolves it to a name for display. */
  createdBy?: string | null;
  id: string;
  subjectType: string;
  currency: string;
  version: number;
  tiers: MatrixTier[];
  /** Null on a version published before the amounts were withdrawn. */
  levels: MatrixLevel[] | null;
  effectiveFrom: string;
  publishedAt: string | null;
  /** CD-80 — this version ends the ladder: from it on, no approval stage. */
  retired?: boolean;
}

/* -------------------------------------------------------------------------- */
/* Audit                                                                       */
/* -------------------------------------------------------------------------- */

/** SUP-04: append-only. `actorUsername` is null for a service account. */
export interface AuditLogRow {
  id: string;
  createdAt: string;
  /** null = a system-level event (no company) */
  companyId: string | null;
  actorUsername: string | null;
  eventType: string;
  resourceType: string | null;
  resourceId: string | null;
}

/** SUP-01 / D-09 — one request type's clock in one company. */
export interface SlaConfigRow {
  id: string;
  companyId: string;
  requestTypeCode: string;
  hours: number;
  businessHours: boolean;
  warnBeforeHours: number;
}

/** §5.4 — one entry of the code-declared permission catalog. */
export interface PermissionRow {
  code: string;
  /** `request` · `approval` · `crm` · `report` · `user` · `audit` · `admin` · `integration` */
  module: string;
  /** `human` = สิทธิ์ของคนใน role · `service` = scope ของบัญชีบริการ (AUTH-06) */
  type: string;
}

export interface RolePermissionRow {
  permissionCode: string;
}

/** Screen A4's left-hand list. `_count.users` is scoped to the active company. */
export interface RoleRow {
  id: string;
  companyId: string | null;
  code: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  active: boolean;
  /**
   * How far up the holder's **own** branch this role's view starts, `null` for
   * none.
   *
   * A level of the chart, not a unit: it resolves against whoever holds the
   * role, so `DEPARTMENT` reaches RND for somebody in RND and Sale for
   * somebody in Sale. Read-only — it opens rows, never buttons.
   */
  visibilityLevel: OrgUnitNode["kind"] | null;
  updatedAt: string;
  permissions: RolePermissionRow[];
  _count: { users: number };
}

/**
 * Screen A4's right-hand panel.
 *
 * `KEYCLOAK_MAPPING` earns the `จาก Keycloak` badge and cannot be revoked
 * here — that grant is replaced wholesale on every login (ROLE-03), so undoing
 * it belongs in Keycloak. `MANUAL` is the emergency binding an admin made, and
 * the only one this screen offers to withdraw.
 */
export interface RoleHolder {
  userId: string;
  username: string;
  displayName: string;
  source: "KEYCLOAK_MAPPING" | "MANUAL";
  grantedAt: string;
  grantedByDisplayName: string | null;
}

/** ROLE-03 — a Keycloak client role (`request-form`) bound to a system role, per company. */
export interface KeycloakRoleMappingRow {
  id: string;
  companyId: string;
  keycloakRole: string;
  roleId: string;
}

/* -------------------------------------------------------------------------- */
/* CRM — Customer Master (CM-xx, spec artifact 856c08fd)                       */
/* -------------------------------------------------------------------------- */

/**
 * One row of the register (`GET /customers`).
 *
 * `taxId` is optional twice over: a customer may not have one, and the
 * SensitiveFieldInterceptor deletes the field entirely for callers without
 * `crm.customer.sensitive.read` (CM-08) — absent, not null, so the screen
 * cannot tell "withheld" from "none" and must not try.
 */
export interface CustomerRow {
  id: string;
  customerCode: string;
  type: "corporate" | "individual" | "government";
  nameTh: string;
  nameEn: string | null;
  taxId?: string | null;
  branchCode: string;
  branchName: string | null;
  headOfficeId: string | null;
  status: "draft" | "active" | "suspended" | "inactive";
  kycVerified: boolean;
  /** CD-61 — from the latest verified KYC; null = never verified. */
  kycRiskLevel?: KycRiskLevel | null;
  /** CD-61 — the KYC runs out on this day (review date or first document expiry). */
  kycExpiresOn?: string | null;
  /** CD-62 — not approved = the customer and its sale orders wait before SAP. */
  approvalStatus?: CustomerApprovalStatus;
  approvalRequestId?: string | null;
  accountOwnerUserId: string | null;
  accountOwner: { id: string; displayName: string } | null;
  segments: {
    value: {
      id: string;
      code: string;
      nameTh: string;
      dimension: { id: string; code: string; nameTh: string };
    };
  }[];
  createdAt: string;
  updatedAt: string;
}

/**
 * CM-01 (redesign #2, 8 ก.ย. 2569) — ที่อยู่/ไซต์ของลูกค้ารายนั้น. Branches
 * are customer rows now; this holds one branch-customer's addresses/sites.
 */
export interface CustomerLocation {
  id: string;
  name: string | null;
  line1: string;
  line2: string | null;
  subDistrict: string | null;
  district: string | null;
  province: string | null;
  postalCode: string | null;
  country: string;
  isBilling: boolean;
  isSite: boolean;
  isPrimary: boolean;
}

export interface CustomerContact {
  id: string;
  name: string;
  role: "decision_maker" | "user" | "procurement" | "finance" | "other";
  position: string | null;
  phone: string | null;
  email: string | null;
  lineId: string | null;
  note: string | null;
  isPrimary: boolean;
}

/** `GET /customers/:id` — the detail page, and later the 360° header card. */
/** CD-70 — one contract in the customer's register. */
export interface CustomerContract {
  runNo: string | null;
  id: string;
  contractNo: string;
  title: string;
  startOn: string | null;
  endOn: string;
  /** Decimal as a string. */
  value: string | null;
  currency: string;
  status: "active" | "renewed" | "ended" | "cancelled";
  opportunityId: string | null;
  requestId: string | null;
  renewalOpportunityId: string | null;
  note: string | null;
}

/** CD-61 — ระดับความเสี่ยงลูกค้า. */
export type KycRiskLevel = "low" | "medium" | "high";

/** CD-61 — one KYC verification on record. */
export interface CustomerKycRecord {
  id: string;
  requestId: string | null;
  status: "verified" | "screening_hit" | "superseded" | "expired";
  riskLevel: KycRiskLevel;
  suggestedRisk: KycRiskLevel;
  clearanceNote: string | null;
  documentsExpireOn: string | null;
  signatories: string | null;
  reviewDueOn: string;
  expiresOn: string;
  recordedAt: string;
}

/** CD-61 — a possible match on the prohibited list. */
export interface KycScreeningMatch {
  entryId: string;
  name: string;
  taxId: string | null;
  reason: string;
  score: number;
  byTaxId: boolean;
}

/** CD-61 — `GET /customers/:id/kyc`. */
export interface CustomerKyc {
  verified: boolean;
  verifiedAt: string | null;
  riskLevel: KycRiskLevel | null;
  expiresOn: string | null;
  screening: { matches: KycScreeningMatch[]; suggestedRisk: KycRiskLevel };
  records: CustomerKycRecord[];
}

/** CD-61 — an entry of the company's prohibited list. */
export interface KycWatchlistEntry {
  id: string;
  name: string;
  taxId: string | null;
  reason: string;
  source: string | null;
  active: boolean;
  createdAt: string;
}

export interface CustomerDetail extends CustomerRow {
  deactivateReason: string | null;
  suspendReason: string | null;
  mergedIntoCustomerId: string | null;
  mergedInto: { id: string; customerCode: string; nameTh: string } | null;
  locations: CustomerLocation[];
  headOffice: {
    id: string;
    customerCode: string;
    nameTh: string;
    branchCode: string;
  } | null;
  branchCustomers: {
    id: string;
    customerCode: string;
    nameTh: string;
    branchCode: string;
    branchName: string | null;
    status: "draft" | "active" | "suspended" | "inactive";
  }[];
  contacts: CustomerContact[];
  createdBy: string | null;
}

/** C360-01 — ตัวเลขการ์ดหน้า 360° (GET /customers/:id/summary). */
export interface CustomerSummary {
  /** null = viewer cannot open that tab — hide the card (2 ธ.ค. 2569). */
  contacts: number | null;
  locations: number | null;
  branchCustomers: number | null;
  /** null = viewer cannot open the deals tab — hide the card (C360-04). */
  opportunities: { open: number; openAmount: number } | null;
  /** null = viewer cannot open the requests tab — hide the card (C360-04). */
  requests: { total: number; open: number | null } | null;
  /** เคสของลูกค้า — นับชุดเดียวกับแท็บเคส; null เมื่อเปิดแท็บเคสไม่ได้. */
  cases?: { total: number; open: number | null } | null;
  /** C360-02 — cached from SAP by the hourly sync; null = never synced. */
  financials: {
    outstanding: number;
    invoiceCount: number;
    asOf: string;
  } | null;
}

/* -------------------------------------------------------------------------- */
/* CRM — Lead + โอกาสการขาย (Opportunity)                                              */
/* -------------------------------------------------------------------------- */

export type LeadStatus =
  | "new"
  | "cannot_contact"
  | "contacted"
  | "qualified"
  | "proposal"
  | "negotiation"
  | "disqualified"
  | "lost"
  | "converted";
export type LeadActivityType =
  | "call"
  | "email"
  | "meeting"
  | "task"
  | "note"
  // CD-85 — ช่องทางเข้าหา
  | "visit"
  | "line"
  | "social";
/** CD-85 — ผลการติดต่อหนึ่งครั้ง. */
export type ActivityOutcome =
  "reached" | "no_answer" | "interested" | "not_interested";
/** CD-85 — สี่อย่างที่ต้องรู้ก่อนเปิดดีล. */
export type DiscoveryItem = "need" | "budget" | "decision_maker" | "timeframe";
/** รหัสขั้นจากรายการของบริษัท (`GET /opportunities/stages`); `won` / `lost` = ปิดแล้ว. */
export type OpportunityStage = string;

/** One stage of the opportunity pipeline — `code` is what `stage` keeps (ตั้งค่าสถานะโอกาสการขาย). */
export interface OpportunityStageOption {
  code: string;
  label: string;
  /** antd Tag colour name. */
  color: string;
  active: boolean;
}

export interface LeadRow {
  id: string;
  /** รหัส Lead `LEAD-{prefix}-xxxxxx` — `null` เฉพาะใบที่ยังไม่ได้เลข */
  leadCode: string | null;
  name: string;
  contactName: string | null;
  contactPosition: string | null;
  phone: string | null;
  mobile: string | null;
  email: string | null;
  /** ผู้ติดต่อหลักเป็นผู้มีอำนาจตัดสินใจ */
  contactIsDecisionMaker: boolean;
  note: string | null;
  sourceCode: string | null;
  /** รายละเอียดแหล่งที่มา เช่น ประเภท Event */
  sourceDetail: string | null;
  /** เวลาที่แปลงเป็นโอกาสการขาย */
  convertedAt: string | null;
  /** CD-71 — แคมเปญที่ Lead นี้มาจาก. */
  campaign?: { id: string; code: string; name: string } | null;
  /** ข้อมูลบริษัท/ลูกค้าเป้าหมาย — free text ระหว่างคัดกรอง (หน้ารายละเอียด Lead). */
  nameEn: string | null;
  taxId: string | null;
  industry: string | null;
  companySize: string | null;
  employeeCount: number | null;
  productGroup: string | null;
  subProduct: string | null;
  projectRevenue: string | number | null;
  addressLine: string | null;
  district: string | null;
  province: string | null;
  postalCode: string | null;
  country: string;
  status: LeadStatus;
  disqualifyReason: string | null;
  customerId: string | null;
  customer: { id: string; customerCode: string; nameTh: string } | null;
  convertedOpportunity: { id: string; opportunityCode: string } | null;
  ownerUserId: string;
  createdAt: string;
  updatedAt: string;
  /** CD-85 Discovery. */
  discoveryNeed: string | null;
  discoveryBudget: string | number | null;
  discoveryBudgetNote: string | null;
  discoveryDecisionMaker: string | null;
  discoveryTimeframe: string | null;
  discovery_missing: DiscoveryItem[];
  /** CD-85 Prospecting — completed contacts only. */
  contact_attempts: number;
  last_contact_at: string | null;
  last_outcome: ActivityOutcome | null;
}

/**
 * กิจกรรมบน Lead — ไม่มี `dueAt` = บันทึกสิ่งที่ทำไปแล้ว (ปิดตั้งแต่สร้าง),
 * มี `dueAt` = นัด/งานที่ต้องตามต่อ จน `completedAt` ถูกติ๊ก.
 */
export interface SalesActivity {
  id: string;
  type: LeadActivityType;
  subject: string;
  detail: string | null;
  dueAt: string | null;
  completedAt: string | null;
  completedBy: string | null;
  completedByName: string | null;
  createdAt: string;
  createdBy: string;
  createdByName: string;
  /** CD-85 — lead activities only. */
  outcome?: ActivityOutcome | null;
}

export interface LeadActivity extends SalesActivity {
  leadId: string;
}

/** CD-75 — one visit photo on a deal's activity (the bytes come separately). */
export interface ActivityPhoto {
  id: string;
  fileName: string;
  fileNo: string | null;
  mimeType: string;
  sizeBytes: number;
  uploadedBy: string;
  uploadedAt: string;
}

/** CD-65 — `GET /opportunities/:id/activities`, รูปเดียวกับกิจกรรมของ Lead. */
export interface OpportunityActivity extends SalesActivity {
  opportunityId: string;
  /**
   * `lead` = ลงไว้บน Lead ที่ดีลนี้แปลงมา — แถวยังเป็นของ Lead จึงแก้ผ่าน
   * `leads/<leadId>/activities/<id>` และไม่มีรูปแนบ.
   */
  source?: "opportunity" | "lead";
  leadId?: string;
  /** CD-75 — photos taken at the visit. */
  photos?: ActivityPhoto[];
}

/** `GET /leads/:id` — หน้ารายละเอียด Lead. */
/** ผู้ติดต่อของ Lead — ผู้ติดต่อหลักไม่มีแถวของตัวเอง id คือคำว่า `primary` */
export interface LeadContact {
  id: string;
  /** `null` = ผู้ติดต่อหลักที่มีแค่เบอร์หรืออีเมล */
  name: string | null;
  position: string | null;
  phone: string | null;
  mobile: string | null;
  email: string | null;
  isPrimary: boolean;
  isDecisionMaker: boolean;
}

export interface LeadDetail extends LeadRow {
  customer: {
    id: string;
    customerCode: string;
    nameTh: string;
    branchName: string | null;
  } | null;
  convertedOpportunity: {
    id: string;
    opportunityCode: string;
    title: string;
    stage: OpportunityStage;
  } | null;
  owner: { id: string; displayName: string } | null;
  /** ผู้ติดต่อทั้งหมด — หลักก่อน (`id = "primary"`) แล้วตามด้วยคนที่เพิ่มทีหลัง */
  contacts: LeadContact[];
  activities: LeadActivity[];
  /** CD-85 — the target account this lead came from. */
  targetAccount: {
    id: string;
    name: string;
    priority: TargetAccountPriority;
    status: TargetAccountStatus;
  } | null;
  /** CD-85 — the company wants Discovery done before a deal (the workflow decides). */
  discovery_required: boolean;  /** what an intake channel (form, AI agent) sent with no column of its own */
  intakeData: Record<string, unknown> | null;
}

/** CD-85 — บริษัทเป้าหมายของแกน Getter. */
export type TargetAccountPriority = "high" | "medium" | "low";
export type TargetAccountStatus =
  "targeting" | "approaching" | "converted" | "dropped";

export interface TargetAccountRow {
  id: string;
  name: string;
  nameEn: string | null;
  taxId: string | null;
  industry: string | null;
  companySize: string | null;
  province: string | null;
  website: string | null;
  note: string | null;
  priority: TargetAccountPriority;
  status: TargetAccountStatus;
  dropReason: string | null;
  ownerUserId: string | null;
  owner: { id: string; displayName: string } | null;
  leadId: string | null;
  lead: {
    id: string;
    name: string;
    status: string;
    convertedOpportunityId: string | null;
  } | null;
  createdAt: string;
}

/** CD-86 — ลูกค้าใหม่ / ขายเพิ่ม / ขายข้าม / ต่ออายุ. */
export type DealType = "new_business" | "upsell" | "cross_sell" | "renewal";

export interface OpportunityRow {
  id: string;
  opportunityCode: string;
  title: string;
  stage: OpportunityStage;
  dealType?: DealType;
  amount: string | number | null;
  currency: string;
  probability: number | null;
  expectedCloseAt: string | null;
  /**
   * PO 10 ก.ย. 2569: null = ผู้มุ่งหวัง — การเปิดโอกาสการขายยังไม่ถือเป็นลูกค้า;
   * ทะเบียนลูกค้าเกิดเมื่อเปิดใบสั่งขาย แล้วค่านี้ถูกผูกกลับ.
   */
  customerId: string | null;
  customer: { id: string; customerCode: string; nameTh: string } | null;
  /** ชื่อผู้มุ่งหวัง — แสดงแทนลูกค้าระหว่างที่ `customerId` ยังว่าง. */
  prospectName: string | null;
  prospectTaxId: string | null;
  ownerUserId: string;
  /** CD-65 — กิจกรรมที่ทำเสร็จล่าสุด (null = ยังไม่เคยมี). */
  lastActivityAt: string | null;
  /** นัดติดตามที่ใกล้ที่สุดที่ยังไม่เสร็จ. */
  nextFollowUpAt: string | null;
  /** ไม่ว่าง = ระบบแจ้งหัวหน้าแล้วว่าดีลเงียบเกินเกณฑ์ และยังไม่มีกิจกรรมใหม่. */
  staleAlertedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type SaleOrderStatus = "open" | "cancelled";

/** CD-88 — การส่งใบสั่งขายเข้า SAP (แยกจากสถานะของใบเอง). */
export type ErpSyncStatus =
  "not_ready" | "pending" | "synced" | "failed" | "skipped";

/** CD-88 — รายการสินค้าของใบสั่งขาย: snapshot จากใบเสนอราคาตอนเปิดใบ. */
export interface SaleOrderLine {
  id: string;
  lineNo: number;
  productCode: string | null;
  description: string;
  quantity: string | number;
  unit: string | null;
  unitPrice: string | number;
  discountPct: string | number;
  lineTotal: string | number;
}

/** ใบสั่งขาย (CD-77 โครงระยะ 1) — จุดที่ผู้มุ่งหวังกลายเป็นลูกค้า. */
export interface SaleOrderRow {
  id: string;
  saleOrderCode: string;
  status: SaleOrderStatus;
  amount: string | number | null;
  currency: string;
  note: string | null;
  orderedAt: string;
  cancelledAt: string | null;
  cancelReason: string | null;
  opportunityId: string;
  opportunity: { id: string; opportunityCode: string; title: string } | null;
  customerId: string;
  customer: { id: string; customerCode: string; nameTh: string } | null;
  /** CD-77: ใบเสนอราคาที่ลูกค้ายอมรับซึ่งใบสั่งขายนี้เปิดตาม. */
  quotationId: string | null;
  quotation: { id: string; quotationNo: string; version: number } | null;
  lines: SaleOrderLine[];
  erpStatus: ErpSyncStatus;
  /** เลขใบสั่งขายที่ SAP ตอบกลับ. */
  erpOrderNo: string | null;
  erpSyncedAt: string | null;
  erpLastError: string | null;
  ownerUserId: string;
  createdAt: string;
  updatedAt: string;
}

export type QuotationStatus =
  | "draft"
  | "pending_approval"
  | "approved"
  | "sent"
  | "accepted"
  | "declined"
  | "superseded"
  | "cancelled";

/** Decimal columns arrive as strings. */
export type Money = string | number;

/**
 * ใบเสนอราคา (CD-76) — หนึ่งแถวต่อเวอร์ชัน. `costTotal`/`marginAmount`/`marginPct`
 * **ไม่มากับ response** สำหรับผู้ที่ไม่มีสิทธิ์เห็นต้นทุน (SCOPE-04 ลบทิ้งที่ API) —
 * หน้าจอต้องถือว่า undefined = ถูกปกปิด ไม่ใช่ศูนย์.
 */
export interface QuotationRow {
  id: string;
  quotationNo: string;
  version: number;
  title: string;
  status: QuotationStatus;
  currency: string;
  validUntil: string | null;
  /** คำนวณที่ server — ใบที่ยังไม่ปิดและเลยวันหมดอายุ (เวลาไทย). */
  expired: boolean;
  netTotal: Money;
  vatAmount: Money;
  grandTotal: Money;
  costTotal?: Money;
  marginAmount?: Money;
  marginPct?: Money | null;
  approvalRequired: boolean;
  approvalRequestId: string | null;
  opportunityId: string;
  opportunity: { id: string; opportunityCode: string; title: string } | null;
  customerId: string | null;
  partyName: string;
  ownerUserId: string;
  submittedAt: string | null;
  sentAt: string | null;
  respondedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface QuotationLine {
  id: string;
  lineNo: number;
  productCode: string | null;
  description: string;
  quantity: Money;
  unit: string | null;
  unitPrice: Money;
  /** ถูกปกปิดสำหรับผู้ไม่มีสิทธิ์เห็นต้นทุน. */
  unitCost?: Money;
  discountPct: Money;
  lineTotal: Money;
  lineCost?: Money;
  /** CD-195 — the standard price this line came from; null = typed by hand. */
  priceId?: string | null;
  /** CD-196 */
  priceModel?: "unit" | "lump_sum" | "monthly";
  termMonths?: number | null;
  /** CD-198 — where the cost came from when started from a Solution. */
  costSource?: string | null;
  /** CD-200 — work type, and the markup the price was filled from. */
  workType?: string | null;
  markupPct?: Money | null;
  /** CD-206 — the date of an SAP cost (ISO); null when typed. */
  costDate?: string | null;
  /** CD-204 — the system's price when quoted below it, why, and by whom. */
  systemPrice?: Money | null;
  overrideReason?: string | null;
  overriddenBy?: string | null;
}

export interface QuotationDetail extends QuotationRow {
  /** CD-206 — SAP costs older than this many days are flagged. */
  costMaxAgeDays?: number;
  /** CD-202 — the company's minimum per work type (none = minMarginPct). */
  minMarginByWorkType?: Record<string, number>;
  /** CD-198 — the Solution version this quotation was started from. */
  solutionId?: string | null;
  solutionVersionNo?: number | null;
  /** CD-196 — monthly charge of the monthly lines (the totals cover the term). */
  monthlyRecurring?: Money;
  companyId: string;
  partyTaxId: string | null;
  contactName: string | null;
  paymentTerms: string | null;
  deliveryTime: string | null;
  warranty: string | null;
  partyFax: string | null;
  sellerMobile: string | null;
  note: string | null;
  subtotal: Money;
  discountTotal: Money;
  vatPct: Money;
  minMarginPct: Money | null;
  approvedAt: string | null;
  responseNote: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  lines: QuotationLine[];
  opportunity: {
    id: string;
    opportunityCode: string;
    title: string;
    stage: OpportunityStage;
    customerId: string | null;
  };
  customer: { id: string; customerCode: string; nameTh: string } | null;
  saleOrders: { id: string; saleOrderCode: string; status: SaleOrderStatus }[];
  versions: {
    id: string;
    version: number;
    status: QuotationStatus;
    netTotal: Money;
    createdAt: string;
  }[];
  approvalRequest: {
    id: string;
    requestNo: string | null;
    status: string;
    typeCode: string;
  } | null;
}

export interface OpportunityDetail extends OpportunityRow {
  companyId: string;
  wonAt: string | null;
  lostAt: string | null;
  lostReasonCode: string | null;
  lostReasonText: string | null;
  customer: {
    id: string;
    customerCode: string;
    nameTh: string;
    branchCode: string;
    branchName: string | null;
    kycVerified: boolean;
  } | null;
  prospectContactName: string | null;
  prospectPhone: string | null;
  prospectEmail: string | null;
  products: { productCode: string; name: string | null }[];
  fromLead: { id: string; name: string; sourceCode: string | null } | null;
  saleOrders: SaleOrderRow[];
  /** CM-04 ชุดงาน B — เตือน ไม่ block. */
  kycWarning: { required: boolean; products: string[] };
  /** CD-81 — the company's contract request type; null = no contract card. */
  contractRequestTypeCode?: string | null;
  /** CD-130 — the type Pre-Sales takes solution requests on. */
  solutionRequestTypeCode?: string | null;
  /** CD-139 — the type Pre-Sales takes Demo/POC requests on. */
  demoRequestTypeCode?: string | null;
}

/** CD-79 — a company's standard trade term (CRM settings). */
export interface TradeTermStandard {
  code: string;
  name: string;
  standardValue: string;
  active?: boolean;
  sortOrder?: number;
}

/** CD-79 — one agreed term, with the standard as it stood that day. */
export interface NegotiationTerm {
  code: string | null;
  name: string;
  agreed: string;
  standard: string | null;
  nonStandard: boolean;
  note: string | null;
}

/** CD-79 — one negotiation round on a deal. */
/** CD-78 — one number held for a deal in Reserve-phone. */
export interface PhoneReservation {
  id: string;
  number: string;
  category: string;
  fee: string | number | null;
  status: "reserved" | "released" | "expired";
  expiresAt: string;
  releasedAt: string | null;
  releaseReason: "manual" | "deal_lost" | null;
  createdAt: string;
  createdByName: string;
  releasedByName: string | null;
}

export interface PhoneReservationsView {
  mode: string;
  holdDays: number;
  maxHoldDays: number;
  reservations: PhoneReservation[];
}

export interface AvailablePhoneNumber {
  number: string;
  category: string;
  fee: number | null;
}

export interface NegotiationRound {
  id: string;
  roundNo: number;
  occurredOn: string;
  summary: string | null;
  terms: NegotiationTerm[];
  nonStandardCount: number;
  /** The contract-review request sent to Legal, when there was one. */
  legalRequestId: string | null;
  /** Why it did not reach Legal (or reached only as a draft). */
  legalSendError: string | null;
  createdBy: string;
  createdByName?: string;
  createdAt: string;
}

export interface OpportunityLostReason {
  code: string;
  name: string;
}

/** CM-04 ชุดงาน B — product ที่ต้องยืนยันตัวตน (KYC), configuration ล้วน. */
export interface KycProductRule {
  id: string;
  productCode: string;
  name: string;
  active: boolean;
}

/** CM-05 — consent badge ต่อผู้ติดต่อ อ่านสดจากระบบ PDPA กลาง (ไม่เก็บซ้ำ). */
export type ConsentState = "granted" | "none" | "withdrawn" | "unknown";

export interface ContactConsentStatus {
  contactId: string;
  email: ConsentState | null;
  phone: ConsentState | null;
  doNotCall: boolean;
}

/** CM-10 — one file row's fate from POST /customers/import. */
export interface ImportRowResult {
  rowNo: number;
  action: "create" | "skip_duplicate" | "error";
  reasons: string[];
  customerCode?: string;
  headOfficeCode?: string;
  /** Head office is an earlier row of the same file (dry run). */
  headOfficeRow?: number;
  /** Skipped: an earlier row of this file has the same ภาษี+สาขา. */
  duplicateOfRow?: number;
  /** No tax id, name matches — warning only; the row is still created. */
  possibleDuplicateOf?: string;
  possibleDuplicateOfRow?: number;
}

export interface ImportResult {
  importId: string;
  mode: "dry_run" | "commit";
  summary: { create: number; skip: number; error: number };
  results: ImportRowResult[];
}

/** CM-01 — one field change: who, when, before/after. */
export interface CustomerFieldChange {
  id: string;
  field: string;
  before: unknown;
  after: unknown;
  changedBy: string | null;
  /** Resolved display name; falls back to the raw id for a departed user. */
  changedByName: string | null;
  changedAt: string;
}

/** C360-03 — one timeline event, already permission-filtered by the backend. */
export interface CustomerTimelineEvent {
  id: string;
  refType: string;
  refId: string | null;
  eventType: string;
  summary: string;
  actorName: string | null;
  occurredAt: string;
}

/** CM-03 — what `POST /customers/check-duplicate` answers. */
export interface CustomerDuplicateCheck {
  duplicate: SimilarCustomer | null;
  /** Same tax id, different branch — the head office the new row links to. */
  headOffice: SimilarCustomer | null;
  similar: SimilarCustomer[];
  threshold: number;
}

export interface SimilarCustomer {
  id: string;
  customerCode: string;
  nameTh: string;
  nameEn: string | null;
  taxId: string | null;
  branchCode: string;
  branchName: string | null;
  status: string;
  similarity: number;
}

/** CM-07 — a segmentation dimension with its values, as the admin screen edits it. */
export interface SegmentDimension {
  id: string;
  code: string;
  nameTh: string;
  active: boolean;
  sortOrder: number;
  values: SegmentValue[];
}

export interface SegmentValue {
  id: string;
  code: string;
  nameTh: string;
  active: boolean;
  sortOrder: number;
}

/** One choice of a Lead's แหล่งที่มา — `code` is what `sourceCode` keeps (ตั้งค่า CRM). */
export interface LeadSourceOption {
  code: string;
  label: string;
  active: boolean;
}

/** One Sub Product of a Lead's Product Group — a Lead keeps the `name`. */
export interface LeadSubProductOption {
  name: string;
  active: boolean;
}

/**
 * One choice of a Lead's Product Group (ตั้งค่า Product Group). A `solution`
 * group has no Sub Products of its own: the Lead picks several from all groups.
 */
export interface LeadProductGroupOption {
  name: string;
  active: boolean;
  solution: boolean;
  subProducts: LeadSubProductOption[];
}

/** CM-02/03 per-company configuration. */
export interface CrmConfig {
  dedupThreshold: number;
  /** CD-76 — margin ขั้นต่ำ (%) ก่อนออกใบเสนอราคา. */
  minMarginPct: number;
  quotationValidityDays: number;
  vatPct: number;
  quotationApprovalTypeCode: string;
  /** ราคามาตรฐานล้วน (ไม่มีส่วนลด ไม่แก้ราคา margin ผ่าน) อนุมัติทันที ไม่ยื่นคำขอ. */
  autoApproveStandardPrice?: boolean;
  /** CD-202 — margin ขั้นต่ำต่อประเภทงาน; ประเภทที่ไม่มี = minMarginPct. */
  minMarginByWorkType?: Record<string, number>;
  /** CD-206 — ต้นทุนคู่ค้าจาก SAP ที่เก่ากว่านี้ (วัน) ถูกเตือน. */
  costMaxAgeDays?: number;
  /** CD-82 — ประเภทคำขอสำหรับอนุมัติการปรับเป้าระหว่างงวด; null = ยังไม่ตั้ง. */
  targetApprovalTypeCode?: string | null;
  /** CD-81 — ประเภทคำขอที่ฝ่ายกฎหมายรับทำสัญญา; null = ไม่แสดงการ์ดสัญญา. */
  contractRequestTypeCode?: string | null;
  /** CD-153 — ประเภทคำขออนุมัติเพดานความรับผิดเกินมูลค่าสัญญา. */
  liabilityApprovalRequestTypeCode?: string | null;
  /** CD-158 — ประเภทคำขอความเห็นความเสี่ยงทางกฎหมาย (ส่งผู้บริหาร). */
  legalRiskOpinionTypeCode?: string | null;
  /** CD-159 — ประเภทคำขออนุมัติสัญญา. */
  contractApprovalTypeCode?: string | null;
  /** CD-185 — project change requests go to the change board as this type. */
  projectChangeTypeCode?: string | null;
  /** CD-191 — a project is asked to be closed as this type. */
  projectCloseTypeCode?: string | null;
  /** CD-253 — the exception request to bill before open points close. */
  deliveryBillingExceptionTypeCode?: string | null;
  /** CD-211 — a detailed design version is approved as this type. */
  projectDesignTypeCode?: string | null;
  projectTechChangeTypeCode?: string | null;
  projectResourceTypeCode?: string | null;
  serviceWorkOrderTypeCode?: string | null;
  /** CD-191 — the documents every project must attach before closing. */
  projectCloseDocuments?: string[];
  /** CD-192 — the health scores at which a project turns amber, and red. */
  projectHealthAmber?: number;
  projectHealthRed?: number;
  projectCostWarnPct?: number;
  projectCostAlertPct?: number;
  /** CD-241 — minutes before an unreceived out-of-hours case goes to the backup. */
  serviceOnCallEscalateMinutes?: number;
  /** CD-246 — repeated faults that suggest one problem. */
  serviceRepeatDays?: number;
  serviceRepeatAsset?: number;
  serviceRepeatModel?: number;
  serviceRepeatCustomerModel?: number;
  /** CD-249 — the user a Customer Portal case is raised under. */
  servicePortalUserId?: string | null;
  /** CD-272 */
  contentApprovalTypeCode?: string | null;
  contentApprovalAll?: boolean;
  /** CD-273 */
  brandApprovalTypeCode?: string | null;
  /** CD-293 — AI SMART handoff request type and each axis's team. */
  smartHandoffTypeCode?: string | null;
  smartGetterOrgUnitId?: string | null;
  smartGovernmentOrgUnitId?: string | null;
  smartPartnerOrgUnitId?: string | null;
  /** CD-294 — whose head receives an ownerless existing customer. */
  smartKeeperOrgUnitId?: string | null;
  /** CD-225 — the company's readiness checklist. */
  projectReadinessChecklist?: string[];
  /** CD-176 — the company's own lines in the manager's receipt of the work. */
  projectIntakeChecklist?: string[];
  /** CD-226 — the as-built documents every project must leave. */
  projectAsBuiltDocuments?: string[];
  projectSoftwareDocuments?: string[];
  /** CD-251 — delivery documents required per work type (saved or standard). */
  deliveryDocuments?: Record<string, string[]>;
  /** CD-130 — the type Pre-Sales takes solution requests on. */
  solutionRequestTypeCode?: string | null;
  /** CD-143 — the type a Solution version is sent for approval on. */
  solutionApprovalTypeCode?: string | null;
  /** CD-139 — the type Pre-Sales takes Demo/POC requests on. */
  demoRequestTypeCode?: string | null;
  /** CD-136 — the type Pre-Sales asks Purchasing for partner prices on. */
  vendorQuoteTypeCode?: string | null;
  /** CD-136 — labour cost per manday by role, until HR (CD-17). */
  presalesLaborRates?: { role: string; rate: number }[];
  /** CD-61 — KYC ใช้ได้กี่เดือนก่อนต้องทบทวน ตามความเสี่ยง. */
  kycReviewMonthsHigh?: number;
  kycReviewMonthsMedium?: number;
  kycReviewMonthsLow?: number;
  /** CD-85 — ต้องทำ Discovery ครบก่อนเปิดดีล (workflow ตัดสิน, หน้าจอเตือน). */
  discoveryRequired?: boolean;
  /** CD-86 — ไม่ได้ติดต่อลูกค้าเดิมเกินกี่วันนับเป็นความเสี่ยง. */
  healthNoContactDays?: number;
  /** ตัวเลือกแหล่งที่มาของ Lead ตามลำดับที่แสดง. */
  leadSources?: LeadSourceOption[];
  /** Product Group / Sub Product ของ Lead ตามลำดับที่แสดง. */
  leadProductGroups?: LeadProductGroupOption[];
  /** ขั้นของโอกาสการขายตามลำดับที่แสดง. */
  opportunityStages?: OpportunityStageOption[];
  /** CD-65 — ไม่มีใครอ่านแล้ว: ย้ายไปเป็นกติกา `opportunity.stale` (CD-53). */
  staleOpportunityDays: number;
  /** หัวกระดาษใบเสนอราคา — null = ไม่ได้ตั้ง. */
  letterheadNameTh: string | null;
  letterheadNameEn: string | null;
  letterheadTaxId: string | null;
  letterheadBranch: string | null;
  letterheadAddress: string | null;
  letterheadPhone: string | null;
  letterheadFax: string | null;
  letterheadEmail: string | null;
  letterheadWebsite: string | null;
  /** data URL (png/jpeg/webp). */
  letterheadLogo: string | null;
  quotationTerms: string | null;
  /** CD-84 — the team a handover goes to by default. */
  handoverOrgUnitId?: string | null;
  /** CD-62 — approval request type per customer type. */
  customerApprovalTypes?: Partial<
    Record<"corporate" | "individual" | "government", string>
  >;
}

/** CM-07 — one assignable value with its dimension, for pickers and filters. */
export interface SegmentOption {
  id: string;
  code: string;
  nameTh: string;
  sortOrder: number;
  dimension: { id: string; code: string; nameTh: string; sortOrder: number };
}

/** SUP-03 — one in-app notification (`GET /notifications`). */
export interface AppNotification {
  id: string;
  eventType: string;
  title: string;
  body: string;
  /** `request` · `approval_case` · `opportunity` — what the row points at. */
  resourceType: string | null;
  resourceId: string | null;
  readAt: string | null;
  createdAt: string;
}

export type NotificationFrequency = "immediate" | "daily";

export interface NotificationPreferences {
  in_app: true;
  in_app_locked: true;
  email: boolean;
  /** false until SMTP exists (open question B) — the screen says so. */
  email_delivery_available: boolean;
  /** CD-51 — the Teams switch; `teams_available` false = no Teams channel. */
  teams: boolean;
  teams_available: boolean;
  /** 18 ธ.ค. 2569 — approval cards in LINE; works only while `line_linked`. */
  line_approval: boolean;
  line_linked: boolean;
  /** CD-52 — Bangkok hour the daily digest goes out, working days. */
  digest_hour: number;
  categories: {
    key: string;
    /** false = urgent (SLA): immediate only. */
    digestible: boolean;
    email: boolean;
    frequency: NotificationFrequency;
  }[];
}

/** `GET /quotations/:id/print` — the customer's copy; never carries cost or margin. */
export interface QuotationPrintView {
  quotation: {
    id: string;
    quotationNo: string;
    version: number;
    status: QuotationStatus;
    title: string;
    currency: string;
    validUntil: string | null;
    paymentTerms: string | null;
    note: string | null;
    partyName: string;
    partyTaxId: string | null;
    contactName: string | null;
    subtotal: Money;
    discountTotal: Money;
    netTotal: Money;
    vatPct: Money;
    vatAmount: Money;
    grandTotal: Money;
    createdAt: string;
    sentAt: string | null;
    lines: {
      lineNo: number;
      productCode: string | null;
      description: string;
      quantity: Money;
      unit: string | null;
      unitPrice: Money;
      discountPct: Money;
      lineTotal: Money;
      /** CD-196 */
      priceModel?: "unit" | "lump_sum" | "monthly";
      termMonths?: number | null;
    }[];
  };
  billTo: {
    name: string;
    customerCode: string | null;
    taxId: string | null;
    branch: string | null;
    address: string | null;
    contactName: string | null;
    phone: string | null;
    email: string | null;
  };
  seller: {
    name: string;
    email: string | null;
    phone: string | null;
  } | null;
  letterhead: {
    nameTh: string;
    nameEn: string | null;
    taxId: string | null;
    branch: string | null;
    address: string | null;
    phone: string | null;
    fax: string | null;
    email: string | null;
    website: string | null;
    logo: string | null;
    terms: string | null;
  };
  /** false = draft / awaiting approval — the page watermarks it. */
  /** CD-196 — monthly charge (the totals already cover the term). */
  monthlyRecurring?: Money;
  isFinal: boolean;
}

/** CD-84 — the three groups of the handover checklist. */
export type HandoverCategory = "commercial" | "requirement" | "commitment";

/** CD-84 — one line of the company's handover checklist (CRM settings). */
export interface HandoverChecklistItem {
  code: string;
  category: HandoverCategory;
  label: string;
  requiresDetail: boolean;
  active?: boolean;
  sortOrder?: number;
}

/** CD-84 — a checklist line as the handover keeps it, with its answer. */
export interface HandoverItem extends HandoverChecklistItem {
  checked: boolean;
  detail: string | null;
}

export type SalesHandoverStatus =
  "draft" | "submitted" | "accepted" | "returned";

export interface HandoverHistoryEntry {
  action: "submitted" | "accepted" | "returned";
  at: string;
  by: string;
  byName: string;
  round: number;
  reason: string | null;
}

/** CD-84 — a won deal's handover to the next team. */
/** CD-144 — the approved Solution version a handover carries, read whole. */
export interface HandoverTechnicalPackage {
  solutionId: string;
  title: string;
  versionId: string;
  versionNo: number;
  approvedAt: string | null;
  summary: string;
  design: string;
  /** CD-133 — the verdict the project inherits, with its conditions. */
  feasibility: string;
  feasibilityNote: string;
  inScope: string[];
  outOfScope: string[];
  deliverables: { title: string; description: string; criteria: string[] }[];
  assumptions: {
    category: string;
    text: string;
    owner?: string;
    neededBy?: string;
  }[];
  requirements: {
    seq: number;
    kind: string;
    text: string;
    assessment: string;
    note: string;
    customerAnswer: string | null;
  }[];
  /** CD-135 — the BOQ the project delivers against. */
  boq: {
    kind: string;
    productCode: string;
    name: string;
    description: string;
    model: string;
    quantity: number;
    unit: string;
    refUnitCost: number | null;
  }[];
  /** CD-138 — the TOR, and how each clause was answered. */
  tor: {
    facts: {
      buyer: string;
      projectNo: string;
      submissionDeadline: string | null;
      bidBond: string;
    } | null;
    clauses: {
      seq: number;
      clauseNo: string;
      text: string;
      mandatory: boolean;
      compliance: string;
      response: string;
      reference: string;
    }[];
  } | null;
  /** CD-139 — the demos and what they showed. */
  demos: {
    seq: number;
    kind: string;
    title: string;
    status: string;
    scheduledOn: string | null;
    criteria: { text: string; result: string; note: string }[];
    outcome: string;
    findings: {
      text: string;
      requiresChange: boolean;
      resolvedVersionNo: number | null;
    }[];
  }[];
  /** CD-141 — the project's risks, highest score first. */
  risks: {
    seq: number;
    title: string;
    description: string;
    likelihood: number;
    impact: number;
    owner: string;
    mitigation: string;
    status: string;
    score: number;
    level: string;
  }[];
  /** CD-140 — the technical Q&A with the customer. */
  clarifications: {
    seq: number;
    question: string;
    answer: string | null;
    respondent: string | null;
    answeredOn: string | null;
    affectsScope: boolean;
  }[];
  files: {
    id: string;
    fileName: string;
    fileNo: string | null;
    mimeType: string;
    sizeBytes: number;
  }[];
}

export interface SalesHandover {
  runNo: string | null;
  id: string;
  opportunityId: string;
  status: SalesHandoverStatus;
  toOrgUnitId: string | null;
  toOrgUnitName: string | null;
  items: HandoverItem[];
  note: string | null;
  round: number;
  submittedAt: string | null;
  submittedByName: string | null;
  decidedAt: string | null;
  decidedByName: string | null;
  returnReason: string | null;
  history: HandoverHistoryEntry[];
  updatedAt: string;
  /** The viewer is in (or leads) the receiving team and it is waiting. */
  canDecide: boolean;
  opportunity: {
    id: string;
    opportunityCode: string;
    title: string;
    amount: string | number | null;
    customerId: string | null;
    customerName: string | null;
    ownerUserId: string;
    ownerName: string;
  } | null;
  /** CD-144 — on a single handover: the technical package it carries. */
  technical?: HandoverTechnicalPackage | null;
}

/** CD-84 — `GET opportunities/:id/handover`. */
export interface DealHandoverView {
  dealWon: boolean;
  editable: boolean;
  defaultOrgUnitId: string | null;
  items: HandoverItem[];
  handover: SalesHandover | null;
  /** CD-144 — attached once sent; before that, what would go with it. */
  technical: HandoverTechnicalPackage | null;
  /** CD-144 — the deal has a Solution but no approved version: cannot be sent. */
  technicalMissing: boolean;
}

/* -------------------------------------------------------------------------- */
/* CD-86 Keeper — portfolio, account plan, health                              */
/* -------------------------------------------------------------------------- */

export type AccountTier = "a" | "b" | "c";
export type HealthLevel = "green" | "amber" | "red";
export type CustomerTouchType =
  "review" | "call" | "email" | "meeting" | "visit" | "line" | "social";

export interface HealthSignal {
  code:
    | "case_breached"
    | "case_serious"
    | "invoice_overdue"
    | "contract_ending"
    | "renewal_lost"
    | "low_satisfaction"
    | "service_csat_low"
    | "no_contact";
  level: "amber" | "red";
  values: Record<string, number | string>;
}

export interface AccountPlanSummary {
  tier: AccountTier;
  target_revenue: number | null;
  review_every_months: number;
  next_review_on: string | null;
}

export interface PortfolioRow {
  id: string;
  customer_code: string;
  name_th: string;
  branch_name: string | null;
  status: string;
  owner: { id: string; displayName: string } | null;
  plan: AccountPlanSummary | null;
  health: { level: HealthLevel; signals: HealthSignal[] };
  last_contact_at: string | null;
  last_satisfaction: number | null;
  /** null = the viewer cannot read deals. */
  open_deals: { count: number; amount: number; expansion: number } | null;
  revenue_12m: number | null;
}

export interface Portfolio {
  rows: PortfolioRow[];
  truncated: boolean;
  summary: {
    accounts: number;
    red: number;
    amber: number;
    green: number;
    without_plan: number;
    reviews_due: number;
    no_expansion: number;
  };
}

export interface CustomerAccount extends PortfolioRow {
  plan:
    (AccountPlanSummary & { goals: string | null; updated_at: string }) | null;
  touchpoints: {
    id: string;
    type: CustomerTouchType;
    occurred_at: string;
    summary: string;
    satisfaction: number | null;
    next_steps: string | null;
    created_by: string;
  }[];
  /** null = the viewer cannot read sales. */
  products:
    | {
        product_code: string | null;
        description: string;
        unit: string | null;
        quantity: number;
        amount: number;
        last_ordered_on: string;
        orders: number;
      }[]
    | null;
  contracts: {
    id: string;
    contractNo: string;
    title: string;
    endOn: string;
    value: string | number | null;
    renewalOpportunityId: string | null;
  }[];
  open_deals_list:
    | {
        id: string;
        opportunityCode: string;
        title: string;
        stage: OpportunityStage;
        dealType: DealType;
        amount: string | number | null;
        expectedCloseAt: string | null;
      }[]
    | null;
}

/** CD-62 — the new-customer approval. */
export type CustomerApprovalStatus = "approved" | "pending" | "rejected";

export interface CustomerApprovalView {
  status: CustomerApprovalStatus;
  request: {
    id: string;
    requestNo: string | null;
    status: string;
    typeCode: string;
  } | null;
  type_code: string | null;
  can_raise: boolean;
}

/**
 * CD-199 — the deal's margin over the latest standing version of each of its
 * quotations. Cost and margin are absent for someone who may not see cost.
 */
export interface DealMargin {
  quotations: {
    id: string;
    quotationNo: string;
    version: number;
    status: QuotationStatus;
    netTotal: Money;
  }[];
  netTotal: Money;
  costTotal?: Money;
  marginAmount?: Money;
  marginPct?: Money | null;
  currency: string;
  minMarginPct: number;
  /** CD-202 */
  minMarginByWorkType?: Record<string, number>;
}

/** P5 `GET /system/users` row — every company the person belongs to, not just the active one. */
export interface SystemUser {
  id: string;
  username: string;
  displayName: string;
  email: string | null;
  status: "ACTIVE" | "SUSPENDED";
  suspendedAt: string | null;
  suspendReason: string | null;
  primaryCompanyId: string | null;
  companies: {
    isPrimary: boolean;
    company: { id: string; code: string; name: string; active: boolean };
  }[];
  systemRoles: { role: { id: string; code: string; name: string } }[];
}

/** P5 `GET /system/companies`. */
export interface SystemCompany {
  id: string;
  code: string;
  name: string;
  docPrefix: string;
  baseCurrency: string;
  active: boolean;
  createdAt: string;
  /** `users` = สมาชิกทั้งหมด (รวมที่ถูกปิด) */
  _count: { users: number; orgUnits: number };
  suspendedMembers: number;
  adminCount: number;
}

/** `GET /system/companies/:id` — ภาพรวมระดับองค์กร ไม่มีข้อมูลงาน */
export interface SystemCompanyDetail extends SystemCompany {
  admins: {
    id: string;
    displayName: string;
    email: string | null;
    status: "ACTIVE" | "SUSPENDED";
  }[];
}

/** P5 `GET /system/roles` — roles no company owns. */
export interface SharedRole {
  id: string;
  code: string;
  name: string;
  description: string | null;
  level: "COMPANY" | "SYSTEM";
  active: boolean;
  isSystem: boolean;
  permissions: RolePermissionRow[];
  _count: { users: number; systemUsers: number };
}
