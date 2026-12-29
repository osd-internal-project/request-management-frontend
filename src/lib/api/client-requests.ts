/**
 * Writes a client component makes while filling in a request.
 *
 * These go through the BFF (`appApi`) rather than `core.ts`: the draft is
 * edited in the browser, and `core.ts` reads the session cookie with
 * `next/headers`, which exists only on the server.
 */
import { adminApi, appApi, type ClientResult } from "./client";
import type {
  SuggestedFlow,
  ChainPreview,
  CodedLabel,
  FlowChainPreview,
  RequestComment,
  RequestAttachment,
  RequestDetail,
  RequestFlowVersion,
  RequestRow,
  RequestSeverity,
  RequestType,
  SubRequestChoice,
  SubRequestSummary,
} from "./types";

export function createDraft(input: {
  type_code: string;
  form_data?: Record<string, unknown>;
  ref_type?: string;
  ref_id?: string;
  /** The person this ticket is handed to. Required by the time it is submitted. */
  receiver_user_id?: string;
  /** Omit to accept the request type's own ทีมผู้รับ. */
  receiver_org_unit_id?: string;
  /** Set when this request is spawned from another one. */
  parent_request_id?: string;
  /** CD-67 — required at submit when the type is a case type. */
  severity?: RequestSeverity;
  /** วันที่ต้องการ, `YYYY-MM-DD`. */
  needed_by_date?: string | null;
}): Promise<ClientResult<RequestRow>> {
  return appApi<RequestRow>("requests", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function saveDraft(
  id: string,
  input: {
    form_data?: Record<string, unknown>;
    ref_type?: string | null;
    ref_id?: string | null;
    receiver_user_id?: string | null;
    receiver_org_unit_id?: string;
    severity?: RequestSeverity | null;
    /** วันที่ต้องการ, `YYYY-MM-DD`; a draft or returned request only. */
    needed_by_date?: string | null;
    /** The `updatedAt` this edit started from; stale → `REQ_STALE`. */
    expected_updated_at?: string;
  },
): Promise<ClientResult<RequestRow>> {
  return appApi<RequestRow>(`requests/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

/**
 * The moves a request can make that were reachable only from the API.
 *
 * `return`, `cancel`, `hold` and `resume` have had routes, DTOs and rules since
 * the foundation sprint, and no button anywhere — so the only way to bounce a
 * request back was to not accept it. Each takes a reason the backend requires:
 * a request that moved backwards with nothing said cannot be explained to the
 * person it moved away from.
 */
/**
 * REQ-04. `reason_code` is singular — one code from the type's own list, which
 * is what makes bounce causes countable. Required only when the type declares
 * a list; a type without one is returned on `note` alone (17 ธ.ค. 2569).
 *
 * This was typed `reason_codes: string[]` until 1 ก.ย. 2569: a field the API
 * has never had. Because the wrapper declared the wrong shape faithfully, the
 * compiler had nothing to object to, and the only symptom was a 400 at the
 * moment somebody tried to bounce a request.
 */
export function returnRequest(
  id: string,
  input: {
    reason_code?: string;
    note: string;
  },
): Promise<ClientResult<RequestRow>> {
  return appApi<RequestRow>(`requests/${id}/return`, {
    method: "POST",
    // `undefined` drops out of the JSON — no list, no code sent.
    body: JSON.stringify({ ...input, reason_code: input.reason_code || undefined }),
  });
}

/**
 * The bounce causes a list row's "ตีกลับ" dialog offers.
 *
 * A row carries no type configuration, so it asks for the request itself —
 * snapshot first, then the live type, the same order the server validates in.
 * Without this the row could only ever send no code, which a type that does
 * declare a list refuses.
 */
export async function getReturnReasons(
  id: string,
): Promise<ClientResult<CodedLabel[]>> {
  const result = await appApi<RequestDetail>(`requests/${id}`);
  if (!result.ok) return result;

  return {
    ok: true,
    data:
      result.data.typeSnapshot?.returnReasonCodes ??
      result.data.requestType?.returnReasonCodes ??
      [],
  };
}

/** What is open under a request, for the dialogs that finish, close, cancel or hand it on. */
export function getSubRequestSummary(id: string): Promise<ClientResult<SubRequestSummary>> {
  return appApi<SubRequestSummary>(`requests/${id}/sub-requests/summary`);
}

/** `sub_requests` is required once a sub-request that could be cancelled is open. */
export function cancelRequest(
  id: string,
  input: { reason: string; sub_requests?: SubRequestChoice },
): Promise<
  ClientResult<
    RequestRow & {
      sub_requests: {
        cancelled: string[];
        skipped: { request: string; reason: string }[];
      };
    }
  >
> {
  return appApi(`requests/${id}/cancel`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function holdRequest(
  id: string,
  /** `follow_up_date` is `YYYY-MM-DD`, today or later. */
  input: { reason: string; follow_up_date: string },
): Promise<ClientResult<RequestRow>> {
  return appApi<RequestRow>(`requests/${id}/hold`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function resumeRequest(
  id: string,
  input: { note?: string } = {},
): Promise<ClientResult<RequestRow>> {
  return appApi<RequestRow>(`requests/${id}/resume`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/** H2.2 — a note on a request, without moving it. */
export function addComment(
  id: string,
  body: string,
): Promise<ClientResult<RequestComment>> {
  return appApi<RequestComment>(`requests/${id}/comments`, {
    method: "POST",
    body: JSON.stringify({ body }),
  });
}

/**
 * APV-02 — the decision, with the reason it now always carries.
 *
 * Approvals required no note until 1 Sep 2026. An approval nobody can explain
 * afterwards is exactly what the authority-usage report is asked for.
 */
export function decideCase(
  caseId: string,
  input: {
    decision: "approve" | "reject" | "return";
    note: string;
    reason_codes?: string[];
  },
): Promise<ClientResult<void>> {
  return appApi<void>(`approvals/${caseId}/decide`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/** REQ-03 — uploads the file itself; the backend stores it in object storage. */
export function uploadAttachment(
  id: string,
  file: File,
  docCode?: string,
): Promise<ClientResult<RequestAttachment>> {
  const form = new FormData();
  form.append("file", file);
  if (docCode) form.append("doc_code", docCode);

  return appApi<RequestAttachment>(`requests/${id}/attachments`, {
    method: "POST",
    body: form,
  });
}

/** Where the browser downloads a stored attachment, through the BFF. */
export function attachmentFileUrl(id: string, attachmentId: string): string {
  return `/api/app/requests/${id}/attachments/${attachmentId}/file`;
}

export function removeAttachment(
  id: string,
  attachmentId: string,
): Promise<ClientResult<void>> {
  return appApi<void>(`requests/${id}/attachments/${attachmentId}`, {
    method: "DELETE",
  });
}

/** A file of the work, attached by whoever carries it; no document code. */
export function uploadWorkAttachment(
  id: string,
  file: File,
): Promise<ClientResult<RequestAttachment>> {
  const form = new FormData();
  form.append("file", file);

  return appApi<RequestAttachment>(`requests/${id}/work-attachments`, {
    method: "POST",
    body: form,
  });
}

export function removeWorkAttachment(
  id: string,
  attachmentId: string,
): Promise<ClientResult<void>> {
  return appApi<void>(`requests/${id}/work-attachments/${attachmentId}`, {
    method: "DELETE",
  });
}

/** The receiver form saved without finishing: a draft, or a correction once completed. */
export function saveReceiverForm(
  id: string,
  data: Record<string, unknown>,
  expectedUpdatedAt?: string,
): Promise<ClientResult<RequestRow>> {
  return appApi<RequestRow>(`requests/${id}/receiver-form`, {
    method: "PATCH",
    body: JSON.stringify({ data, expected_updated_at: expectedUpdatedAt }),
  });
}

/** The viewer has seen the other side's edits; clears the banner. */
export function acknowledgeEdits(
  id: string,
): Promise<ClientResult<{ acknowledged: true }>> {
  return appApi<{ acknowledged: true }>(`requests/${id}/edits/ack`, {
    method: "POST",
  });
}

/**
 * The named receiver accepts the ticket — the working clock starts here. Also
 * how somebody accepts work handed to them mid-way, which moves no clock.
 */
export function receiveRequest(id: string): Promise<ClientResult<RequestRow>> {
  return appApi<RequestRow>(`requests/${id}/receive`, { method: "POST" });
}

/** The person it was handed to does not take it; it goes back to whoever held it. */
export function declineRequest(
  id: string,
  input: { reason: string },
): Promise<ClientResult<RequestRow>> {
  return appApi<RequestRow>(`requests/${id}/decline`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/** Hands the work on — `ASSIGNED` the first time, `HANDOVER` afterwards. */
export function assignRequest(
  id: string,
  input: {
    assignee_user_id: string;
    /** The team they were picked from; the request's receiving team follows. */
    receiver_org_unit_id?: string;
    note?: string;
    /** Sub-requests that go along; the new person becomes their requester. */
    sub_request_ids?: string[];
  },
): Promise<ClientResult<RequestRow>> {
  return appApi<RequestRow>(`requests/${id}/assign`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/**
 * A head hands the team's request to one of the team (17 ธ.ค. 2569): its
 * receiver before anyone received it, its assignee after.
 */
export function transferRequest(
  id: string,
  input: { assignee_user_id: string; note?: string; sub_request_ids?: string[] },
): Promise<ClientResult<RequestRow>> {
  return appApi<RequestRow>(`requests/${id}/transfer`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/**
 * The requester sends it to somebody else (23 ธ.ค. 2569): while nobody has
 * accepted it, or after it came back. A team alone queues it there.
 */
export function changeReceiver(
  id: string,
  input: {
    receiver_user_id?: string;
    receiver_org_unit_id?: string;
    note?: string;
  },
): Promise<ClientResult<RequestRow>> {
  return appApi<RequestRow>(`requests/${id}/receiver`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/** The doing team says the work is finished. */
/**
 * H2.2 ข้อ 3 — finishing the work, with the receiver's form if the type has one.
 *
 * The data is optional here and required by the *type*: `receiverFormSchema`
 * says which fields are mandatory, and `complete` refuses without them.
 */
export function completeRequest(
  id: string,
  receiverFormData?: Record<string, unknown>,
): Promise<ClientResult<RequestRow>> {
  return appApi<RequestRow>(`requests/${id}/complete`, {
    method: "POST",
    body: JSON.stringify(
      receiverFormData ? { receiver_form_data: receiverFormData } : {},
    ),
  });
}

/** The requester accepts the result and the ticket ends. */
/** H2.2 — closing may carry a note, and does not have to. */
export function closeRequest(
  id: string,
  note?: string,
): Promise<ClientResult<RequestRow>> {
  return appApi<RequestRow>(`requests/${id}/close`, {
    method: "POST",
    body: JSON.stringify(note ? { note } : {}),
  });
}

/** The requester sends finished work back to whoever did it (23 ธ.ค. 2569). */
export function reopenRequest(
  id: string,
  body: { reason: string },
): Promise<ClientResult<RequestRow>> {
  return appApi<RequestRow>(`requests/${id}/reopen`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function submitRequest(id: string): Promise<ClientResult<RequestRow>> {
  return appApi<RequestRow>(`requests/${id}/submit`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

/** REQ-04 — a returned request goes back in, edits or not. */
export function resubmitRequest(
  id: string,
): Promise<ClientResult<RequestRow>> {
  return appApi<RequestRow>(`requests/${id}/resubmit`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

/**
 * APV-02 — the route this request would take, before it is submitted.
 *
 * Asked of the server rather than computed here: the ceilings live in a
 * published matrix that an admin can change, and a copy of the rules in the
 * browser would start disagreeing with the real routing the moment they did.
 */
export function previewChain(input: {
  subject_type: string;
  amount?: string;
  /**
   * Whose chart a `หัวหน้าทีม` level climbs.
   *
   * Omitted means the caller, which is right for the `:pre` ladder and wrong
   * for the one that reviews finished work — that one follows whoever carries
   * the request, so the receiver chosen on this screen is who to send.
   */
  chart_owner_user_id?: string;
}): Promise<ClientResult<ChainPreview>> {
  return appApi<ChainPreview>("approvals/preview", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/**
 * APV-02 for a type on a v2 flow: the approval steps the flow itself holds.
 *
 * `previewChain` asks about a matrix, and a v2 flow routes off none — asked
 * only that, FI05 showed one approver where its flow has two steps. A type
 * with no v2 flow answers `flow_v2: false`, and the matrices are the route.
 */
export function previewFlowChain(input: {
  request_type_id: string;
  /** Whose chart a level that follows the worker climbs; omitted, the caller's. */
  receiver_user_id?: string;
}): Promise<ClientResult<FlowChainPreview>> {
  return appApi<FlowChainPreview>("approvals/preview/flow", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/* --- REQ-01 (screen A2): request types are configuration ------------------ */

export function createRequestType(input: {
  code: string;
  name: string;
  /** The default ทีมผู้รับ for requests of this type. */
  receiver_org_unit_id?: string;
  form_schema: Record<string, unknown>;
  receiver_form_schema?: Record<string, unknown>;
  eligible_org_unit_ids?: string[];
  required_docs?: { code: string; name: string; required?: boolean }[];
  /** Defaults to the session company; the admin screen passes the company tab on screen. */
  company_ids?: string[];
  return_reason_codes?: { code: string; name: string }[];
  sla_hours?: number;
  sla_coverage?: string;
  sla_starts_at?: string;
  active?: boolean;
}): Promise<ClientResult<RequestType>> {
  return adminApi<RequestType>("request-types", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/**
 * REQ-01 — removes a type outright.
 *
 * Answers 409 `REQ_TYPE_IN_USE` once anything has been raised against it, so
 * the caller shows the server's message rather than deciding for itself.
 */
export function deleteRequestType(
  code: string,
): Promise<ClientResult<void>> {
  return adminApi<void>(`request-types/${code}`, { method: "DELETE" });
}

export function updateRequestType(
  code: string,
  input: Record<string, unknown>,
): Promise<ClientResult<RequestType>> {
  return adminApi<RequestType>(`request-types/${code}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

/** Every published flow version of a type in one company, newest first. */
export function getRequestFlows(
  code: string,
  companyId: string,
): Promise<ClientResult<RequestFlowVersion[]>> {
  return adminApi<RequestFlowVersion[]>(
    `request-types/${code}/flows?company_id=${encodeURIComponent(companyId)}`,
  );
}

/** A v2 draft restated from the type's current settings; writes nothing. */
export function getSuggestedFlow(
  code: string,
  companyId: string,
): Promise<ClientResult<SuggestedFlow>> {
  return adminApi<SuggestedFlow>(
    `request-types/${code}/flows/suggested?company_id=${encodeURIComponent(companyId)}`,
  );
}

/** Publishes the next flow version; requests already submitted keep theirs. */
export function publishRequestFlow(
  code: string,
  input: Record<string, unknown>,
): Promise<ClientResult<RequestFlowVersion>> {
  return adminApi<RequestFlowVersion>(`request-types/${code}/flows`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/** Moves the work to another step of the type's flow (forward or back). */
export function advanceRequest(
  id: string,
  toStep: string,
): Promise<ClientResult<RequestRow>> {
  return appApi<RequestRow>(`requests/${id}/advance`, {
    method: "POST",
    body: JSON.stringify({ to_step: toStep }),
  });
}

/** Saves draft answers to the current step's form; checked only on leaving. */
export function saveStepForm(
  id: string,
  data: Record<string, unknown>,
): Promise<ClientResult<RequestRow>> {
  return appApi<RequestRow>(`requests/${id}/step-form`, {
    method: "PATCH",
    body: JSON.stringify({ data }),
  });
}

/** One outcome of a batch decision; each case is decided on its own (APV-04). */
export interface BatchDecideResult {
  case_id: string;
  ok: boolean;
  status?: string;
  error?: { code: string; message: string };
}

/** Decides up to 50 cases with one note; a refusal on one does not undo the rest. */
export function batchDecide(input: {
  caseIds: string[];
  decision: "approve" | "reject";
  note: string;
}): Promise<ClientResult<{ results: BatchDecideResult[] }>> {
  return appApi<{ results: BatchDecideResult[] }>("approvals/batch-decide", {
    method: "POST",
    body: JSON.stringify({
      case_ids: input.caseIds,
      decision: input.decision,
      note: input.note,
    }),
  });
}
