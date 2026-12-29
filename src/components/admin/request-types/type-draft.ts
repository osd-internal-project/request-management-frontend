import type {
  CodedLabel,
  ReceiveMode,
  RequestType,
  RequiredDoc,
  SeverityTargets,
  SlaCoverage,
  SlaStart,
  SubRequestTypeRule,
} from "@/lib/api/types";
import { rowsFromSchema, toSchema, type FieldRow } from "./schema-rows";

/** A type without a coverage counts the clock round the clock, as the backend does. */
export const DEFAULT_COVERAGE: SlaCoverage = "H24X7";

/** A type without a start counts from the first receive, as the backend does. */
export const DEFAULT_SLA_START: SlaStart = "RECEIVE";

/** What a type starts with when it is made here (28 ธ.ค. 2569); existing types keep theirs. */
export const NEW_TYPE_COVERAGE: SlaCoverage = "H8X5";
export const NEW_TYPE_SLA_START: SlaStart = "SUBMIT";

/** A type without a mode queues a team-only request, as the backend does for a new type. */
export const DEFAULT_RECEIVE_MODE: ReceiveMode = "POOL";

/** Everything the รายละเอียด tab edits, held as one value until บันทึก. */
export interface TypeDraft {
  readonly name: string;
  readonly description: string;
  readonly slaHours: number | null;
  readonly coverage: SlaCoverage;
  readonly slaStart: SlaStart;
  /** null = warned once 75% of the time is used. */
  readonly slaWarnHours: number | null;
  /** CD-67 — set = a case type in the company being edited. */
  readonly severityTargets: SeverityTargets | null;
  readonly receiver: string | null;
  readonly fixedReceiver: string | null;
  /** 17 ธ.ค. 2569 — a request sent to the team alone: queue it or pick a member. */
  readonly receiveMode: ReceiveMode;
  readonly eligibleUnits: string[];
  readonly refRequired: boolean;
  readonly rows: FieldRow[];
  /** The receiver's form, kept beside the requester's. */
  readonly receiverRows: FieldRow[];
  readonly docs: RequiredDoc[];
  readonly reasons: CodedLabel[];
  readonly subRequests: SubRequestTypeRule[];
}

export function draftFrom(type: RequestType | undefined): TypeDraft {
  return {
    name: type?.name ?? "",
    description: type?.description ?? "",
    slaHours: type?.slaHours ?? null,
    coverage: type ? (type.slaCoverage ?? DEFAULT_COVERAGE) : NEW_TYPE_COVERAGE,
    slaStart: type ? (type.slaStartsAt ?? DEFAULT_SLA_START) : NEW_TYPE_SLA_START,
    slaWarnHours: type?.slaWarnHours ?? null,
    severityTargets: type?.severityTargets ?? null,
    receiver: type?.receiverOrgUnitId ?? null,
    fixedReceiver: type?.receiverUserId ?? null,
    receiveMode: type?.receiveMode ?? DEFAULT_RECEIVE_MODE,
    eligibleUnits: type?.eligibleUnits?.map((entry) => entry.orgUnitId) ?? [],
    refRequired: type?.refRequired ?? false,
    rows: rowsFromSchema(type?.formSchema),
    receiverRows: rowsFromSchema(type?.receiverFormSchema),
    docs: type?.requiredDocs ?? [],
    reasons: type?.returnReasonCodes ?? [],
    subRequests: type?.subRequestTypes ?? [],
  };
}

/** The PATCH body for บันทึก. */
export function draftToPatch(draft: TypeDraft): Record<string, unknown> {
  return {
    name: draft.name,
    // Sent even when blank: emptying the box has to clear it on the server.
    description: draft.description,
    form_schema: toSchema(draft.rows),
    ...(draft.slaHours === null ? {} : { sla_hours: draft.slaHours }),
    sla_coverage: draft.coverage,
    sla_starts_at: draft.slaStart,
    // Sent even when null: clearing the box has to restore the default.
    sla_warn_hours: draft.slaWarnHours,
    // Sent even when null: unticking the case box has to reach the server.
    severity_targets: draft.severityTargets,
    // `null` clears the receiver's form; an empty editor means the type has
    // no second step rather than a step with no fields.
    receiver_form_schema: draft.receiverRows.length
      ? toSchema(draft.receiverRows)
      : null,
    // Sent whole. An empty list is the meaningful value "every group may
    // raise this", so omitting it when nothing is selected would make the
    // selector unable to reopen a type to everybody.
    eligible_org_unit_ids: draft.eligibleUnits,
    ref_required: draft.refRequired,
    // Sent even when cleared. Omitting it made `allowClear` on the ทีมผู้รับ
    // selector a lie: the field emptied on screen, the save left the old
    // team in place, and reopening the type put it back.
    receiver_org_unit_id: draft.receiver,
    // Sent even when cleared, like the team: null hands the choice back to the requester.
    receiver_user_id: draft.fixedReceiver,
    receive_mode: draft.receiveMode,
    required_docs: draft.docs,
    return_reason_codes: draft.reasons,
    sub_request_types: draft.subRequests,
    // `approval_policy` is deliberately not sent. The approval route moved
    // off this screen entirely (31 Aug 2026) — it is edited on A1, and a
    // half-copy here would be a second place for it to drift.
  };
}
